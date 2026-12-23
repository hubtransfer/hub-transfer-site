// Authentication via GAS backend

import { HUB_CENTRAL_URL } from "./trips";
import { crachaParam } from "./cracha";
import { apagarDadosMotorista, avisarSeRecusada, prazoSessaoNova } from "./motoristaSessao";
import { limparPassosAoSair } from "./passos";
import { apagarProvasJaEnviadas } from "./provasGuardadas";
import { semAcesso } from "./sessaoPainel";
import { apagarDadosPortal } from "./portalHotelUrl";

export interface AuthSession {
  name: string;
  role: "admin" | "driver" | "hotel" | "restaurante";
  code?: string;
  phone?: string;
  cracha?: string;   // devolvido pelo validateLogin — segue nos action=viagens do admin e do portal
  /** 18/12: hotel do portal novo (Lioz): reserva direto na HUB-Central com as acções «hotel…» (nunca getHotelUrl/addTransfer) */
  portalCentral?: boolean;
  hotelCode?: string;
  expiresAt?: number; // timestamp — session expires after 8 hours
}

const SESSION_KEY = "hub_session";
const SESSION_TTL = 8 * 60 * 60 * 1000; // 8 hours (o motorista tem 7 dias: motoristaSessao.ts)

export function getSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const session: AuthSession = JSON.parse(raw);
    // Validate required fields
    if (!session.name || !session.role) { clearSession(); return null; }
    // Check expiry
    if (session.expiresAt && Date.now() > session.expiresAt) { clearSession(); return null; }
    return session;
  } catch {
    clearSession();
    return null;
  }
}

/** Check session exists AND has the correct role for a route */
export function requireSession(expectedRole: "admin" | "driver" | "hotel" | "restaurante"): AuthSession | null {
  const session = getSession();
  if (!session) return null;
  if (session.role !== expectedRole) return null;
  return session;
}

/**
 * Destino variável (GAS do hotel ou URL configurado no admin): o crachá é uma
 * credencial da HUB-Central e só segue para a HUB-Central, nunca para outro /exec.
 */
export function ehHubCentral(url: string | null | undefined): boolean {
  return !!url && url.split("?")[0].trim() === HUB_CENTRAL_URL;
}
export function crachaPara(url: string | null | undefined): string {
  return ehHubCentral(url) ? crachaParam() : "";
}

export function setSession(session: AuthSession): void {
  // Add expiry if not set
  // Motorista: 7 dias; gestão, hotéis e restaurantes: as 8 h de sempre
  if (!session.expiresAt) {
    session.expiresAt = prazoSessaoNova(session.role, Date.now(), SESSION_TTL);
  }
  // Entrar apaga o nome e as viagens guardadas de qualquer motorista anterior:
  // na app do motorista só o crachá deste login decide quem é (caso de 21/11).
  apagarDadosMotorista(localStorage);
  limparPassosAoSair(localStorage); // 23/12: ficam só os passos por gravar (cada um só segue com o motorista que o deu)
  // …e a lista guardada do portal de outro login (um hotel só vê as suas)
  apagarDadosPortal(localStorage);
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  // Also set legacy keys for backward compatibility (o motorista já não tem nenhuma)
  if (session.role === "hotel") {
    localStorage.setItem("hub_hotel_name", session.name);
    if (session.code) localStorage.setItem("hub_hotel_code", session.code);
  }
}

export function clearSession(): void {
  try { localStorage.removeItem(SESSION_KEY); } catch { /* */ }
  // Sair apaga também o nome e as viagens guardadas do motorista
  try { apagarDadosMotorista(localStorage); limparPassosAoSair(localStorage); apagarProvasJaEnviadas(); } catch { /* */ }
  try { apagarDadosPortal(localStorage); } catch { /* */ }
  try {
    localStorage.removeItem("hub_hotel_name");
    localStorage.removeItem("hub_hotel_code");
    localStorage.removeItem("hub_restaurante_session");
  } catch { /* */ }
}

/** Frontend validation before sending to backend */
export function validateLoginInput(name: string, password: string): string | null {
  if (name.trim().length < 2) return "Insira o seu nome.";
  if (password.trim().length < 2) return "Insira a senha.";
  return null;
}

export function getRedirectPath(role: string): string {
  switch (role) {
    case "admin": return "/admin/trips";
    case "driver": return "/driver/trips";
    case "hotel": return "/portal";
    case "restaurante": return "/restaurante";
    default: return "/login";
  }
}

const LS_ADMIN_EMAIL = "hub_admin_email";

export function getAdminEmail(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(LS_ADMIN_EMAIL) || "";
}

export function setAdminEmail(email: string): void {
  localStorage.setItem(LS_ADMIN_EMAIL, email);
}

/** @deprecated No-op — passwords are validated 100% on the backend */
export function getLocalAdminPassword(): string | null {
  return null;
}

/** @deprecated No-op — passwords are validated 100% on the backend */
export function setLocalAdminPassword(_pwd: string): void {
  // No-op: passwords should never be stored in localStorage
}

export async function validateLogin(
  name: string,
  password: string,
): Promise<{ success: boolean; session?: AuthSession; message?: string }> {
  // Minimal frontend validation
  const validationError = validateLoginInput(name, password);
  if (validationError) return { success: false, message: validationError };

  // 100% backend validation — no localStorage, no blocked lists
  try {
    const url = `${HUB_CENTRAL_URL}?action=validateLogin&name=${encodeURIComponent(name)}&password=${encodeURIComponent(password)}`;
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();

    if (data.success) {
      const session: AuthSession = {
        name: data.name || name,
        role: data.role,
        code: data.code,
        phone: data.phone,
        ...(data.cracha ? { cracha: String(data.cracha) } : {}),
        ...(data.role === "hotel" && data.portalCentral === true ? { portalCentral: true, hotelCode: String(data.hotelCode || data.code || "").toUpperCase() } : {}),
      };
      return { success: true, session };
    }
    return { success: false, message: data.message || "Nome ou senha incorrectos" };
  } catch {
    return { success: false, message: "Erro de conexão. Tente novamente." };
  }
}

// ─── Hotel URL management (backend-first, local fallback) ───

const FALLBACK_HOTEL_URLS: Record<string, string> = {
  ELH: "https://script.google.com/macros/s/AKfycbzt67dsRUlVfhTUHUtpdCUCN6ejEkU_CKlQ-JJ0PLrPboikkHSdWF0_6unIkVykkxxSog/exec",
  EMH: "https://script.google.com/macros/s/AKfycbxiEN9sN8MynFS4DOsfwOqVcB_3y1FobWeOk_Dl8ftJ318LCDixBSi0T82TnNgca_UuEA/exec",
};

/** Fetch hotel URL from backend, fallback to hardcoded if network fails */
export async function fetchHotelUrl(code: string): Promise<string> {
  try {
    const url = `${HUB_CENTRAL_URL}?action=getHotelUrl&code=${encodeURIComponent(code.toUpperCase())}&t=${Date.now()}${crachaParam()}`;
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    avisarSeRecusada(data);
    if (data.success && data.url) return data.url;
  } catch { /* network error — use fallback */ }
  return FALLBACK_HOTEL_URLS[code.toUpperCase()] || "";
}

/** Synchronous fallback for initial renders (hardcoded only) */
export function getHotelUrlSync(code: string): string {
  return FALLBACK_HOTEL_URLS[code.toUpperCase()] || "";
}

/** Save hotel URL to backend */
export async function saveHotelUrl(
  code: string,
  newUrl: string,
): Promise<{ success: boolean; message: string }> {
  try {
    const url = `${HUB_CENTRAL_URL}?action=updateHotelUrl&code=${encodeURIComponent(code.toUpperCase())}&url=${encodeURIComponent(newUrl)}&t=${Date.now()}${crachaParam()}`;
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    avisarSeRecusada(data);
    return { success: !!data.success, message: data.message || "" };
  } catch {
    return { success: false, message: "Erro de conexão. Tente novamente." };
  }
}

export interface Partner {
  id?: string;
  name: string;
  phone?: string;
  email?: string;
  status?: string;
  hasPassword?: boolean;
  rowIndex?: string;
}

export interface Hotel {
  code: string;
  name: string;
  hasPassword?: boolean;
  rowIndex?: string;
  gasUrl?: string;
}

export async function getPartners(): Promise<{ drivers: Partner[]; hotels: Hotel[]; semAcesso?: boolean }> {
  try {
    const url = `${HUB_CENTRAL_URL}?action=getPartners&t=${Date.now()}${crachaParam()}`;
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    avisarSeRecusada(data);
    return {
      semAcesso: semAcesso(data),
      drivers: data.drivers || [],
      hotels: data.hotels || [],
    };
  } catch {
    return { drivers: [], hotels: [] };
  }
}

export async function updatePassword(
  type: "driver" | "hotel",
  rowIndex: string,
  newPassword: string,
): Promise<{ success: boolean; message: string }> {
  try {
    const url = `${HUB_CENTRAL_URL}?action=updatePassword&type=${type}&rowIndex=${encodeURIComponent(rowIndex)}&newPassword=${encodeURIComponent(newPassword)}${crachaParam()}`;
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    avisarSeRecusada(data);
    return { success: !!data.success, message: data.message || "" };
  } catch (e) {
    return { success: false, message: "Erro de conexão" };
  }
}
