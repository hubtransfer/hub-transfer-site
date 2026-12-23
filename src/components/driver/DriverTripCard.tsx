"use client";

import { TriangleAlert, Handshake, Ban, Mic, Car, MapPin, Navigation, CircleCheck, Plane, CircleX, Zap, Paperclip } from "lucide-react";
import Icone from "@/components/shared/Icone";
import React, { useMemo, useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import type { HubViagem, Driver } from "@/lib/trips";
import {
  HUB_CENTRAL_URL,
  detectTipo,
  grupoTipo,
  temAeroporto,
  splitLocation,
  cleanHora,
  calcDriverPrice,
  resolveLanguage,
  getSourceLabel,
  getMapUrl,
  getWazeUrl,
  isNoShowViagem,
  isCanceladaViagem,
} from "@/lib/trips";
import { SeloDesfecho, type OpcaoCancelar } from "@/components/shared/CancelarViagem";
import { generateDriverWhatsAppURL, generateDriverSmsURL } from "@/lib/driver-templates";
import { getOriginFlag, bandeiraDaViagem } from "@/lib/countryFlags";
import { delayColor, computeFlightState, derivarDepOriginal } from "@/lib/flightUtils";
import HoraRiscada from "@/components/shared/HoraRiscada";
import NoShowModal from "@/components/driver/NoShowModal";
import SwipeBar from "@/components/shared/SwipeBar";
import LiveProgressStrip from "@/components/live/LiveProgressStrip";
import { statusMotoristaToPasso, type LiveTsPassos } from "@/lib/live";
import EsperaControl from "@/components/admin/EsperaControl";
import ReferenciaCopiar from "@/components/admin/ReferenciaCopiar";
import SeloSemVoo from "@/components/shared/SeloSemVoo";
import SeloCadeirinha from "@/components/shared/SeloCadeirinha";
import SeloSite from "@/components/shared/SeloSite";
import VooLink, { urlVoo } from "@/components/admin/VooLink";
import { crachaParam, comCracha } from "@/lib/cracha";
import { avisarSeRecusada } from "@/lib/motoristaSessao";
import type { TipoPasso } from "@/lib/passos";
import { rotuloMotorista, rotuloGestor, tipoNoCartao } from "@/lib/rotuloViagem";
import { horaDoCartao, horaMudou } from "@/lib/ordemDoDia";
import { ehViagemTalixo, chaveParagem, paragemJaVista, marcarParagemVista, armazenamentoDoTelemovel } from "@/lib/talixo";
import AvisoTalixo from "@/components/driver/AvisoTalixo";
import { corDeTexto } from "@/lib/coresTexto";
import ParagemTalixo from "@/components/driver/ParagemTalixo";



/* ─── Helpers ─── */

/* ─── SVG Brand Icons ─── */
const WhatsAppIcon = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
);
const MapsIcon = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" /><circle cx="12" cy="10" r="3" /></svg>
);
const WazeIcon = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current"><path d="M12 2C6.5 2 2 6.5 2 12c0 2.3.8 4.4 2.1 6.1L2 22l3.9-2.1c1.7 1.3 3.8 2.1 6.1 2.1 5.5 0 10-4.5 10-10S17.5 2 12 2zm-2 13c-.6 0-1-.4-1-1s.4-1 1-1 1 .4 1 1-.4 1-1 1zm4 0c-.6 0-1-.4-1-1s.4-1 1-1 1 .4 1 1-.4 1-1 1zm2-4H8c0-2.2 1.8-4 4-4s4 1.8 4 4z" /></svg>
);
const SmsIcon = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /></svg>
);
const PhoneIcon = () => (
  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.127.96.361 1.903.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0122 16.92z" /></svg>
);

/* ─── Color config ─── */

const TYPE_COLORS = {
  CHEGADA:      { text: "text-[#F5C518]", bg: "bg-[#F5C518]/15", border: "border-l-[#F5C518]", hex: "#F5C518" },
  RECOLHA:      { text: "text-txt-azul", bg: "bg-[#3B82F6]/10", border: "border-l-[#3B82F6]", hex: "#3B82F6" },
  TOUR:         { text: "text-txt-roxo", bg: "bg-[#A855F7]/10", border: "border-l-[#A855F7]", hex: "#A855F7" },
  RESTAURANTE:  { text: "text-txt-lilas", bg: "bg-[#C084FC]/10", border: "border-l-[#C084FC]", hex: "#C084FC" },
  TRANSFER:     { text: "text-[#2DD4BF]", bg: "bg-[#2DD4BF]/10", border: "border-l-[#2DD4BF]", hex: "#2DD4BF" },
} as const;
function ts(tipo: string) { return TYPE_COLORS[tipo as keyof typeof TYPE_COLORS] ?? { text: "text-texto-2", bg: "bg-gray-500/10", border: "border-l-gray-500", hex: "#999" }; }

const HOLD_MS = 1000;
const SWIPE_PX = 140;

/* ─── Estado "FALTA O ÁUDIO" ─── */
// O backend passa a escrever "AGUARDA ÁUDIO" na coluna R quando a viagem foi
// entregue mas o áudio do cliente ainda não chegou. O getViagens devolve então
// concluida=false e status="AGUARDA ÁUDIO", que não bate em nenhum dos filtros
// de conclusão — a viagem fica sozinha na lista activa, sem alterar filtro nenhum.
// Enquanto o backend não escrever esse valor, nada disto se activa.

const TEL_HUB = "351928283652";  // WhatsApp da Roberta HUB — nunca o do cliente

function precisaDeAudio(v: HubViagem): boolean {
  // No-show nunca entra neste estado: não há viagem, não há áudio.
  if (/NO[-_\s]?SHOW/i.test(String(v.status || ""))) return false;
  if (/NO[-_\s]?SHOW/i.test(String(v.statusMotorista || ""))) return false;
  return /AGUARDA\s*[ÁA]UDIO/i.test(String(v.status || ""));
}

// ⚠️ A PRIMEIRA LINHA É LIDA PELO SERVIDOR. Não mudar o formato.
function textoDoAudio(v: HubViagem): string {
  // Lê qualquer campo em segurança, mesmo os que ainda não estão no tipo.
  const campo = (k: string): string => {
    const x = v as unknown as Record<string, unknown>;
    return String(x[k] ?? "").trim();
  };

  const data = (v.date || v.flightDate || "").trim();
  const telLimpo = campo("phone").replace(/\D/g, "");
  const voo = campo("flight");
  const aterrou = campo("arrTime");
  const jaAterrou = campo("statusVoo").toUpperCase().indexOf("ATERRIS") > -1;

  // Bloco 1 — quem é o cliente (a 1ª linha é a que o servidor lê)
  const b1 = [`🎙️ ÁUDIO VIAGEM ${v.id}`];
  const ident = [campo("client"), campo("pax") ? campo("pax") + " pax" : "", campo("language")]
    .filter(Boolean).join(" · ");
  if (ident) b1.push(ident);
  if (telLimpo) b1.push("📞 +" + telLimpo);

  // Bloco 2 — o voo e a hora combinada
  const b2 = [
    data,
    voo ? "voo " + voo : "",
    aterrou ? (jaAterrou ? "aterrou " + aterrou : "previsão " + aterrou) : "",
    v.pickupTime ? "recolha " + v.pickupTime : "",
  ].filter(Boolean).join(" · ");

  // Blocos 3 e 4 — moradas completas, cada uma na sua linha
  const b3 = "📍 RECOLHA\n" + String(v.origin || "").trim();
  const b4 = "🏁 DESTINO\n" + String(v.destination || "").trim();

  // Bloco 5 — as horas reais do percurso do motorista
  const h1 = [
    campo("horaACaminho") ? "A caminho " + campo("horaACaminho") : "",
    campo("horaNoLocal") ? "No local " + campo("horaNoLocal") : "",
  ].filter(Boolean).join(" · ");
  const h2 = [
    campo("horaInicio") ? "Início " + campo("horaInicio") : "",
    campo("horaFim") ? "Fim " + campo("horaFim") : "",
  ].filter(Boolean).join(" · ");
  const b5 = [h1, h2].filter(Boolean).join("\n");

  return [b1.join("\n"), b2, b3, b4, b5, "Vou gravar já a seguir 👇"]
    .filter(Boolean).join("\n\n");
}

function urlDoAudio(v: HubViagem): string {
  // api.whatsapp.com/send e não wa.me: o redireccionamento do wa.me troca os emojis por «�»
  return `https://api.whatsapp.com/send?phone=${TEL_HUB}&text=${encodeURIComponent(textoDoAudio(v))}`;
}

// Avisa o backend de que o motorista contactou o cliente — coluna CM.
// A coluna responde a "já falaste com o cliente?", não a "mandaste WhatsApp?":
// o canal (whatsapp/sms) vai entre parênteses no campo motorista, texto livre.
// sendBeacon porque o clique navega para o wa.me/sms:: um fetch normal era
// cancelado a meio pelo browser e o registo perdia-se sem erro nenhum.
// 23/11/2026: onde o browser deixa, vai por fetch com keepalive (também sobrevive
// à navegação) para se ler a resposta: com a sessão recusada ({ok:false,
// motivo:"sessao"}) o botão desfaz a hora e a app do motorista volta à senha.
function suportaKeepalive(): boolean {
  try { return typeof Request !== "undefined" && "keepalive" in new Request("/"); } catch { return false; }
}

function registarContactoCliente(v: HubViagem, motorista: string, canal: string, onRecusada?: () => void) {
  const payload = JSON.stringify(comCracha({
    rowIndex: v.rowIndex ?? "",  // o MESMO identificador do updateDriverStatus
    id: v.id,                    // reserva, se não houver rowIndex
    motorista: `${motorista} (${canal})`.trim(),
  }));
  const url = "/api/motorista/mensagem-enviada";
  if (onRecusada && suportaKeepalive()) {
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    })
      .then((r) => (r.status === 204 ? null : r.json().catch(() => null)))
      .then((json) => { if (avisarSeRecusada(json)) onRecusada?.(); })
      .catch(() => {});
    return;
  }
  const enviou =
    typeof navigator !== "undefined" &&
    typeof navigator.sendBeacon === "function" &&
    navigator.sendBeacon(url, new Blob([payload], { type: "application/json" }));
  if (!enviou) {
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  }
}

// "19/08/2026 14:33 · Victor Santiago" → "19/08 14:33" (sem o ano). Sem match
// → "" (o botão volta ao estado por clicar; nunca mostrar a string inteira).
function extrairDiaHora(s: string): string {
  const m = /\b(\d{1,2}\/\d{1,2})\/\d{4}\s+(\d{1,2}:\d{2})\b/.exec(s);
  return m ? `${m[1]} ${m[2]}` : "";
}

/* ─── Props ─── */

interface DriverTripCardProps {
  viagem: HubViagem;
  drivers?: Driver[];                                                      // admin only
  onDarBaixa: (id: string, rowIndex: string, cardId: string) => void;
  onShowNameplate: (name: string, destination?: string) => void;
  onSetDriver?: (cardId: string, driver: string) => void;                  // admin only
  onDispatch?: (cid: string, type: string, client: string, lang: string, origin: string, hora: string) => void;
  onClientMsg?: (cid: string, type: string, client: string, lang: string, origin: string, hora: string, phone: string) => void;
  onSmsMsg?: (cid: string, type: string, client: string, lang: string, origin: string, hora: string, phone: string) => void;
  driverName?: string;  // logged-in driver name (driver mode) or selected driver (admin mode)
  onNoShow?: (tripId: string) => void;  // called after no-show proofs submitted
  onCancelar?: (viagem: HubViagem, inicial?: OpcaoCancelar) => void;  // admin only — janela Cancelar / No-show
  /** App do motorista (23/12): os passos e o no-show respondem logo e gravam-se por trás (src/lib/passos.ts) */
  onPasso?: (viagem: HubViagem, tipo: TipoPasso) => void;
  onRefresh?: () => void;  // triggered after each swipe to re-fetch fresh data
  mode?: "driver" | "admin";
  /** «Ajuda» (só motorista): pílula discreta no topo do cartão; a página decide se aparece */
  ajuda?: { texto: string; tom: "normal" | "espera" | "alerta" | "feito"; onAbrir: () => void };
  isNext?: boolean;     // first non-done trip gets hero treatment
  isHistorical?: boolean; // viewing past date — don't dim completed trips
  /** Só o gestor: o que a página dele põe por cima do «Atribuir motorista» (o histórico de trocas). Ignorado no modo motorista. */
  extraGestor?: React.ReactNode;
}

/* ================================================================== */
/*  COMPONENT                                                          */
/* ================================================================== */

export default function DriverTripCard({
  viagem, drivers, onDarBaixa, onShowNameplate,
  onSetDriver, onDispatch, onClientMsg, onSmsMsg,
  driverName: driverNameProp,
  onNoShow,
  onCancelar,
  onPasso,
  onRefresh,
  mode = "driver",
  ajuda,
  isNext = false,
  isHistorical = false,
  extraGestor,
}: DriverTripCardProps) {
  /* ─ Tick for countdown refresh ─ */
  const [, setTick] = useState(0);
  useEffect(() => { const id = setInterval(() => setTick((t) => t + 1), 30000); return () => clearInterval(id); }, []);

  /* ─ Copy toast ─ */
  const [toast, setToast] = useState("");
  const copyWithToast = useCallback((text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setToast("Copiado!");
      setTimeout(() => setToast(""), 2000);
    }).catch(() => {});
  }, []);

  /* ─ Derived data ─ */
  const cardId = viagem.id || (viagem.client || "x").replace(/\W/g, "");
  const tipo = detectTipo(viagem.origin || "", viagem.flight || "", viagem.type, viagem.tipoViagem);
  const hora = cleanHora(viagem.pickupTime || "");
  const lang = resolveLanguage(viagem.language || "", viagem.phone);
  const price = calcDriverPrice(viagem);
  const isDone = viagem.concluida || viagem.status === "CONCLUIDA" || viagem.status === "FINALIZOU";
  // sourceLabel (TLX/HEY/WT…) é só para a lógica e para o gestor — o motorista
  // nunca vê a operadora (decisão do Junior, 22/11/2026): usar sempre `rotulo`.
  const sourceLabel = getSourceLabel(viagem);
  const rotulo = mode === "admin"
    ? rotuloGestor({ tipo, categoriaNome: viagem.categoriaNome, operadora: sourceLabel })
    : rotuloMotorista({ tipo, categoriaNome: viagem.categoriaNome });
  const c = ts(tipo);
  const passo = statusMotoristaToPasso(viagem.statusMotorista);
  // Horas reais por etapa (getViagens ainda não as envia — enquanto vierem
  // vazias, o tsToHora devolve "" e a faixa fica como hoje: só a Agendada).
  const tsPassos = useMemo<LiveTsPassos>(() => {
    const x = viagem as unknown as Record<string, unknown>;
    const h = (k: string) => String(x[k] ?? "").trim();
    return { acaminho: h("horaACaminho"), nolocal: h("horaNoLocal"), emviagem: h("horaInicio"), fim: h("horaFim") };
  }, [viagem]);
  const aguardaAudio = precisaDeAudio(viagem);
  // NO_SHOW pode vir da col R ("NO-SHOW") ou da BD/56 ("NO_SHOW") — cobrir ambas
  const isNoShowTrip = isNoShowViagem(viagem);
  // CANCELADA (R = «Cancelado»): a viagem já não se faz — selo, sem deslizar,
  // sem no-show e sem a janela de cancelar. Ganha ao no-show (nunca coexistem).
  const isCancelada = isCanceladaViagem(viagem);
  const encerrada = isNoShowTrip || isCancelada;
  // Motorista numa viagem cancelada: sem preço e sem nenhuma forma de contactar
  // o cliente (número, WhatsApp, SMS, ligar). O admin continua a ver tudo.
  const semContacto = isCancelada && mode === "driver";
  const telCliente = semContacto ? "" : (viagem.phone || "");

  const hasFlightNumber = !!(viagem.flight && viagem.flight.trim());
  // "🇧🇷 Brasil" → só o emoji junto ao voo; o nome do país fica no title
  const bandeiraEmoji = bandeiraDaViagem(viagem.bandeira);
  // TRANSFER: sem aeroporto, sem linha de voo
  const hasFlight = tipo !== "TRANSFER" && hasFlightNumber && (tipo === "CHEGADA" || !!(viagem.depAirport || viagem.depIata || viagem.arrTime));

  // Real-time flight state — recalculates every 30s
  const [flightTick, setFlightTick] = useState(0);
  useEffect(() => {
    if (!hasFlight) return;
    const id = setInterval(() => setFlightTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, [hasFlight]);

  const flight = useMemo(() => {
    if (!hasFlight) return null;
    void flightTick; // dependency to force recalc
    return computeFlightState(viagem.depTime || "", viagem.arrTime || "", hora, viagem.statusVoo || "", parseInt(viagem.atrasoMin || "0", 10) || 0, viagem.etaChegada || "", viagem.depActualFull || viagem.depTimeFull || "", viagem.etaChegadaFull || "");
  }, [hasFlight, viagem.depTime, viagem.arrTime, hora, viagem.statusVoo, viagem.atrasoMin, flightTick]);

  const arrTime = cleanHora(viagem.arrTime || "");
  const delayMin = parseInt(viagem.atrasoMin || "0", 10) || 0;
  const dColor = delayMin > 0 ? delayColor(delayMin) : "";

  // TLX (Talixo): o controlo da Talixo em destaque — a hora K manda, crua,
  // sem nenhuma conta local. As restantes plataformas ficam como estavam.
  // 02/12/2026 — o backend novo manda horaFixa (o /driver deixa de receber a operadora); o antigo não: cai no sourceLabel
  const isTLX = viagem.horaFixa ?? (sourceLabel === "TLX");
  // Gestor: o voo já está na linha da referência — não se repete na linha «Dados em breve» do cartão fechado
  const vooNaLinhaRef = mode === "admin" && !!urlVoo(viagem.flight);
  // Recolha original — o backend AINDA NÃO envia pickupOriginal; enquanto
  // vier vazio nunca há risco no pickup (o HoraRiscada trata disso).
  const pickupOriginal = cleanHora(viagem.pickupOriginal || "");

  // Adjusted pickup: only change if etaChegada+15min > original pickupTime.
  // NUNCA para TLX — nenhuma soma local (ETA+15) se aplica a viagens TLX.
  const adjustedPickup = useMemo(() => {
    if (isTLX) return "";
    const eta = (viagem.etaChegada || viagem.arrTime || "").trim();
    if (!eta || !hora) return "";
    const etaM = (() => { const [h, m] = eta.split(":").map(Number); return isNaN(h) || isNaN(m) ? null : h * 60 + m; })();
    const pickM = (() => { const [h, m] = hora.split(":").map(Number); return isNaN(h) || isNaN(m) ? null : h * 60 + m; })();
    if (etaM === null || pickM === null) return "";
    const needed = etaM + 15; // ETA + 15min for disembark/baggage
    if (needed > pickM) {
      const h = Math.floor(needed / 60) % 24;
      const m = needed % 60;
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    }
    return ""; // original pickup is fine
  }, [isTLX, viagem.etaChegada, viagem.arrTime, hora]);

  // Origin flag + IATA code from depIata; a coluna Bandeira Origem do backend
  // cobre os casos em que o dicionário local não conhece o aeroporto
  const depIata = (viagem.depIata || "").toUpperCase().trim();
  const originFlag = getOriginFlag(depIata) || bandeiraEmoji;

  // Rota do voo pronta do backend ("🇪🇸 MAD → 🇵🇹 LIS"). Defensivo: só usa
  // quando vem preenchida, não começa por "❓" e o split pelo "→" dá exactamente
  // 2 partes (backend pode não estar republicado). Origem à esquerda, destino à direita.
  const rotaVooRaw = (viagem.rotaVoo || "").trim();
  const rotaVooParts = rotaVooRaw && !rotaVooRaw.startsWith("❓")
    ? rotaVooRaw.split("→").map((p) => p.trim())
    : [];
  const rotaVooValida = rotaVooParts.length === 2 && !!rotaVooParts[0] && !!rotaVooParts[1];
  const rotaOrigem = rotaVooValida ? rotaVooParts[0] : "";
  const rotaDestino = rotaVooValida ? rotaVooParts[1] : "";

  // Departure delay + pares (original, actual) da regra do risco à Google
  const depDelayMin = parseInt(viagem.depDelay || "0", 10) || 0;
  const arrOriginal = (viagem.arrOriginal || "").trim();
  const etaChegada = (viagem.etaChegada || "").trim();
  const depTime = (viagem.depTime || "").trim();
  // CHEGADA actual do voo: a real (arrTime, só depois de aterrar), senão o ETA
  const chegadaAtual = arrTime || etaChegada;
  // DESCOLAGEM: a original não vem no payload — deriva-se (duração constante)
  const depOriginal = derivarDepOriginal(depTime, chegadaAtual, arrOriginal);
  const isLanded = (viagem.statusVoo || "").toUpperCase().replace(/[_\s]+/g, " ").includes("ATERRISADO") || (viagem.statusVoo || "").toUpperCase().includes("LANDED");

  // A hora grande do cartão e a original (riscada quando difere): TLX → a recolha crua; com voo → a aterragem
  // real, senão a ETA, senão a programada; sem voo → a recolha. É a MESMA função que ordena as listas
  // (src/lib/ordemDoDia.ts): a ordem do Plano do Dia e do motorista segue sempre a hora que aqui se vê.
  const { atual: displayTime, original: displayOriginal } = horaDoCartao(viagem, tipo, isTLX);
  // «mudou»: a hora que vale já não é a original (voo atrasado/adiantado, hora nova da Talixo)
  const horaNova = horaMudou(displayOriginal, displayTime);

  // Talixo (14/12/2026): o motorista faz TODOS os passos na app da Talixo — na nossa app não há barra
  // de 4 passos nem gesto de concluir; no lugar deles, o aviso «Faça esta viagem na app da Talixo». O gestor mantém a
  // barra (rede de segurança se a sincronização falhar). Ver src/lib/talixo.ts.
  const talixo = ehViagemTalixo(viagem);
  const passosNaTalixo = talixo && mode === "driver";
  // Viagem da Talixo por fazer (motorista E gestor, 4.ª versão): o cartão inteiro laranja, «TALIXO» grande no topo e
  // o aviso «INICIE NA APP TALIXO» no lugar da barra. O ecrã de paragem é só do motorista.
  const cartaoLaranja = talixo && !isDone && !encerrada;
  const comParagem = cartaoLaranja && mode === "driver";


  /* ─ No-Show modal ─ */
  const [noShowOpen, setNoShowOpen] = useState(false);

  /* ─ Cliente contactado (optimista + confirmação do backend no refresh) ─ */
  // Qualquer canal conta (WhatsApp ou SMS): a coluna CM regista "já falaram
  // com o cliente", não o meio. O sendBeacon é disparar e esquecer: marca-se
  // logo no clique; o getViagens confirma via msgEnviada (coluna CM).
  const horaRegistada = extrairDiaHora(String(
    (viagem as unknown as Record<string, unknown>)["msgEnviada"] ?? "",
  ));
  const [waHora, setWaHora] = useState(horaRegistada);
  useEffect(() => { if (horaRegistada) setWaHora(horaRegistada); }, [horaRegistada]);

  // Regista o contacto (qualquer canal) e marca a hora optimista — chamado
  // ANTES do window.open: o beacon sobrevive à navegação, um fetch não.
  const registarContacto = useCallback((canal: string) => {
    registarContactoCliente(viagem, driverNameProp || viagem.driver || "", canal,
      mode === "admin" ? undefined : () => setWaHora(horaRegistada));  // gestor: como antes (sendBeacon)
    const agora = new Date();
    setWaHora(`${String(agora.getDate()).padStart(2, "0")}/${String(agora.getMonth() + 1).padStart(2, "0")} ${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`);
  }, [viagem, driverNameProp, mode, horaRegistada]);

  /* ─ Expand / Collapse ─ */
  const [expanded, setExpanded] = useState(false);
  /* ─ Talixo (motorista): ecrã de paragem ao abrir, uma vez por viagem ─ */
  const [paragem, setParagem] = useState(false);
  const chaveDaParagem = chaveParagem(viagem);
  const toggleExpand = useCallback(() => {
    if (swipeState !== "idle") return;
    setExpanded((e) => {
      const abrir = !e;
      if (abrir && comParagem && !paragemJaVista(chaveDaParagem, armazenamentoDoTelemovel())) setParagem(true);
      return abrir;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comParagem, chaveDaParagem]);
  // Gestor, Talixo: a rede de segurança (a barra) fica escondida atrás de «A sincronização falhou?» + confirmação
  const [redeConfirmar, setRedeConfirmar] = useState(false);
  const [redeAberta, setRedeAberta] = useState(false);
  useEffect(() => { if (!expanded) { setRedeConfirmar(false); setRedeAberta(false); } }, [expanded]);
  const entendiParagem = useCallback(() => {
    marcarParagemVista(chaveDaParagem, armazenamentoDoTelemovel());
    setParagem(false);
  }, [chaveDaParagem]);
  // Tocar ou arrastar onde estava a barra de passos: vibra e o ecrã de paragem volta
  const tocouNaZonaDosPassos = useCallback((e: React.SyntheticEvent) => {
    e.stopPropagation();
    try { navigator.vibrate?.([200, 100, 200]); } catch { /* sem vibração */ }
    setParagem(true);
  }, []);

  /* ─ Swipe-to-complete (Uber style) ─ */
  const [swipeState, setSwipeState] = useState<"idle" | "holding" | "armed" | "swiping" | "completing">("idle");
  const [swipeX, setSwipeX] = useState(0);
  const holdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startXRef = useRef(0);

  const clearHold = useCallback(() => { if (holdRef.current) { clearTimeout(holdRef.current); holdRef.current = null; } }, []);

  const onDown = useCallback((e: React.PointerEvent) => {
    if (isDone) return;
    startXRef.current = e.clientX;
    // Ctrl+Click on desktop → skip hold, go straight to armed
    if (e.ctrlKey || e.metaKey) {
      setSwipeState("armed");
      return;
    }
    setSwipeState("holding");
    holdRef.current = setTimeout(() => setSwipeState("armed"), HOLD_MS);
  }, [isDone]);

  const onMove = useCallback((e: React.PointerEvent) => {
    if (swipeState === "holding") { if (Math.abs(e.clientX - startXRef.current) > 10) { clearHold(); setSwipeState("idle"); } return; }
    if (swipeState === "armed" || swipeState === "swiping") { setSwipeX(Math.max(0, e.clientX - startXRef.current)); setSwipeState("swiping"); }
  }, [swipeState, clearHold]);

  const onUp = useCallback(() => {
    clearHold();
    if (swipeState === "swiping" && swipeX >= SWIPE_PX) {
      setSwipeState("completing");
      setTimeout(() => { onDarBaixa(viagem.id, viagem.rowIndex ?? "", cardId); setSwipeState("idle"); setSwipeX(0); }, 400);
    } else if (swipeState === "armed" || swipeState === "swiping") {
      // Didn't complete — back to idle, treat as tap
      setSwipeState("idle"); setSwipeX(0);
    } else {
      setSwipeState("idle"); setSwipeX(0);
    }
  }, [swipeState, swipeX, viagem.id, viagem.rowIndex, cardId, onDarBaixa, clearHold]);

  const onCancel = useCallback(() => { clearHold(); setSwipeState("idle"); setSwipeX(0); }, [clearHold]);

  const isArmed = swipeState === "armed";
  const isSwiping = swipeState === "swiping";
  const isSwipeActive = isArmed || isSwiping;
  const isCompleting = swipeState === "completing";
  const swipePct = Math.min(swipeX / SWIPE_PX, 1);

  // Swipe color: gold when armed, green when threshold reached
  const swipeColor = swipePct >= 1 ? "#7EAA6E" : "#F0D030";

  // Gesto de concluir (segurar e arrastar o cartão aberto). Nunca nas viagens da Talixo (motorista e gestor).
  const gestoAtivo = expanded && !isDone && !encerrada && !talixo;
  // Destaque reluzente da Talixo nas listas (motorista e Plano do Dia) — só enquanto a viagem está por fazer
  const brilhoTalixo = talixo && !isDone && !encerrada;

  /* ─── Address helpers ─── */
  const originLoc = useMemo(() => splitLocation(viagem.origin || ""), [viagem.origin]);
  const destLoc = useMemo(() => splitLocation(viagem.destination || ""), [viagem.destination]);

  /* ================================================================ */
  /*  RENDER                                                           */
  /* ================================================================ */

  return (
    // reducedMotion="user": com as animações desligadas no telemóvel, a lista muda de ordem sem deslizar
    <MotionConfig reducedMotion="user">
    <motion.div
      layout
      onPointerDown={gestoAtivo ? onDown : undefined}
      onPointerMove={gestoAtivo ? onMove : undefined}
      onPointerUp={gestoAtivo ? onUp : undefined}
      onPointerCancel={gestoAtivo ? onCancel : undefined}
      data-talixo={talixo ? "1" : undefined}
      className={`
        relative rounded-2xl border overflow-hidden border-l-4 select-none ${brilhoTalixo ? "talixo-brilho" : ""} ${cartaoLaranja ? "cartao-talixo" : ""}
        ${isSwipeActive || isCompleting ? "border-l-[#F0D030]" : isCancelada ? "border-l-[#990000]" : isNoShowTrip ? "border-l-[#7F1D1D]" : aguardaAudio ? "border-l-[#F0D030]" : c.border}
        ${encerrada ? "bg-[#151515] border-[#2A2A2A]" : ""}
        ${!encerrada && isDone && !isHistorical ? "opacity-40 bg-[#1A1A1A] border-[#2A2A2A]" : ""}
        ${!encerrada && isDone && isHistorical ? "bg-[#1A1A1A] border-[#2A2A2A]" : ""}
        ${!encerrada && !isDone && aguardaAudio ? "bg-[#1A1A00] border-[#2A2A1A] ring-1 ring-[#F0D030]/40 animate-gold-pulse" : ""}
        ${!encerrada && !isDone && !aguardaAudio && isNext ? "bg-[#1A1A00] border-[#2A2A1A] ring-1 ring-[#F0D030]/20" : ""}
        ${!encerrada && !isDone && !aguardaAudio && !isNext ? "bg-[#1A1A1A] border-[#2A2A2A] opacity-90" : ""}
        ${isSwipeActive || isCompleting ? `ring-2 ring-[${swipeColor}]/30` : ""}
      `}
      style={{
        transform: isSwiping ? `translateX(${swipeX}px)` : isCompleting ? "translateX(100vw)" : undefined,
        transition: isSwiping ? "none" : "all 0.4s cubic-bezier(0.4, 0, 0.2, 1)",
        // cancelada sem cinzento: o selo vermelho tem de se ler
        filter: isNoShowTrip && !isCancelada ? "grayscale(0.55)" : undefined,
      }}
      animate={isCompleting ? { x: "100vw", opacity: 0 } : { x: 0, opacity: (isDone && !isHistorical && !isCancelada) ? 0.4 : isCancelada ? 0.8 : isNoShowTrip ? 0.65 : 1 }}
      transition={{ duration: 0.4 }}
    >
      {/* ── Copy toast ── */}
      <AnimatePresence>
        {toast && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="absolute top-2 left-1/2 -translate-x-1/2 z-30 bg-[#F0D030] text-black text-xs font-bold px-3 py-1.5 rounded-lg shadow-lg">
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Swipe overlay (Uber style) ── */}
      <AnimatePresence>
        {isSwipeActive && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center"
          >
            {isSwiping && (
              <div className="absolute bottom-0 left-0 right-0 h-1.5 rounded-full overflow-hidden bg-[#1A1A1A]">
                <motion.div className="h-full rounded-full" style={{ width: `${swipePct * 100}%`, backgroundColor: swipeColor }} />
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Hold indicator ── */}
      {swipeState === "holding" && (
        <div className="absolute inset-0 z-10 pointer-events-none rounded-2xl border-2 border-[#F0D030]/20 animate-pulse" />
      )}

      {/* ════════════════════════════════════════════════ */}
      {/*  COLLAPSED VIEW (always visible)                */}
      {/* ════════════════════════════════════════════════ */}
      <div className={`cursor-pointer ${cartaoLaranja ? "talixo-tinta" : ""}`} onClick={toggleExpand}>
        {/* Talixo (motorista): o nome em letras do tamanho da hora — reconhece-se na lista sem ler */}
        {cartaoLaranja && (
          <p data-testid="talixo-titulo" className="px-4 pt-3 -mb-1 font-black leading-none tracking-wide" style={{ fontSize: "1.5rem" }}>
            TALIXO
          </p>
        )}
        {/* L1: Tipo · Categoria (motorista) ou Operadora · Tipo · Categoria (gestor) + estado.
            Sem «uppercase»: a categoria mostra-se como vem («Sedan», «MPV»). */}
        <div className="px-4 pt-3 flex items-center justify-between">
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold font-mono leading-none" style={{ fontSize: "0.65rem", letterSpacing: "0.5px", color: corDeTexto(c.hex) }}>{rotulo}</span>
            {/* SITE: reserva feita no site — só o gestor (o motorista nunca vê canal nem referência) */}
            {mode === "admin" && <SeloSite referencia={viagem.referencia} />}
            {/* «MUDOU»: a hora que vale já não é a original (está riscada ao lado da nova). Na linha de cima,
                para não tirar largura ao nome do cliente. */}
            {horaNova && !isDone && !encerrada && (
              <span data-testid="hora-mudou"
                className={`inline-flex items-center rounded px-1 py-[3px] font-mono text-[9px] font-bold leading-none tracking-wide ${cartaoLaranja ? "talixo-painel text-[var(--hub-gold)] bg-[#0A0A0A]" : "text-[#0A0A0A] bg-[#F59E0B]"}`}>
                MUDOU
              </span>
            )}
          </span>
          <div className="flex items-center gap-2">
          {/* Ajuda — só no motorista, só em viagens por acabar (a página decide).
              stopPropagation: tocar na pílula não expande o cartão nem arma o deslizar. */}
          {mode === "driver" && ajuda && !isDone && !encerrada && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); ajuda.onAbrir(); }}
              onPointerDown={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 h-6 px-2 rounded-full font-mono text-[10px] font-semibold leading-none whitespace-nowrap border transition-colors"
              style={
                ajuda.tom === "alerta" ? { color: "#F59E0B", borderColor: "#F59E0B80", background: "#F59E0B1A" }
                : ajuda.tom === "espera" ? { color: "#F0D030", borderColor: "#F0D03080", background: "#F0D0301A" }
                : ajuda.tom === "feito" ? { color: "#22C55E", borderColor: "#22C55E80", background: "#22C55E1A" }
                : { color: "#BDBDBD", borderColor: "#3A3A3A", background: "transparent" }
              }
            >
              {ajuda.tom === "espera" && <span className="w-1.5 h-1.5 rounded-full bg-[#F0D030] animate-pulse" />}
              {ajuda.tom === "alerta" && <Icone de={TriangleAlert} />}
              {ajuda.tom === "normal" && <Icone de={Handshake} />}
              {ajuda.texto}
            </button>
          )}
          {/* Controlo de espera — o chip só existe com esperaEstado preenchido.
              Gestão: painel completo com acções. Motorista: variante SÓ LEITURA
              (chip + cabeçalho + linha do tempo + telefone), sem onRefresh
              porque não há acção nenhuma que o dispare. */}
          {mode === "admin"
            ? <EsperaControl viagem={viagem} onRefresh={onRefresh} />
            : !semContacto && <EsperaControl viagem={viagem} variant="driver" />}
          {isCancelada ? (
            <SeloDesfecho desfecho="cancelada" className="text-[9px]" />
          ) : isNoShowTrip ? (
            <span className="text-[9px] font-bold font-mono px-1.5 py-0.5 rounded bg-[#7F1D1D]/50 text-txt-vermelho inline-flex items-center gap-1">
              <Icone de={Ban} /> No-Show
            </span>
          ) : aguardaAudio && mode !== "driver" ? (
            <span className="text-[9px] font-bold font-mono px-1.5 py-0.5 rounded bg-[#F0D030]/15 text-[#F0D030] inline-flex items-center gap-1">
              <Icone de={Mic} /> FALTA O ÁUDIO
            </span>
          ) : !aguardaAudio && viagem.statusMotorista && viagem.statusMotorista !== "AGUARDANDO" && (
            <span data-testid="etiqueta-estado" className="text-[9px] font-bold font-mono px-1.5 py-0.5 rounded inline-flex items-center gap-1" style={{
              backgroundColor: viagem.statusMotorista === "A_CAMINHO" ? "#9CA3AF20" : viagem.statusMotorista === "NO_LOCAL" ? "#3B82F61A" : viagem.statusMotorista === "EM_VIAGEM" ? "#22C55E1A" : viagem.statusMotorista === "FINALIZADO" ? "#D4A01720" : "#6B728020",
              color: viagem.statusMotorista === "A_CAMINHO" ? "#BDBDBD" : viagem.statusMotorista === "NO_LOCAL" ? corDeTexto("#3B82F6") : viagem.statusMotorista === "EM_VIAGEM" ? corDeTexto("#22C55E") : viagem.statusMotorista === "FINALIZADO" ? "#D4A017" : corDeTexto("#6B7280"),
            }}>
              {viagem.statusMotorista === "A_CAMINHO" ? <><Icone de={Car} /> A caminho</> : viagem.statusMotorista === "NO_LOCAL" ? <><Icone de={MapPin} /> No local</> : viagem.statusMotorista === "EM_VIAGEM" ? <><Icone de={Navigation} /> Em viagem</> : viagem.statusMotorista === "FINALIZADO" ? <><Icone de={CircleCheck} /> Concluído</> : viagem.statusMotorista}
            </span>
          )}
          </div>
        </div>

        {/* L2: ETA time | name (clickable→nameplate) | driver+price */}
        <div className="flex items-center gap-3 px-4 py-1">
          <span className="flex-shrink-0 font-bold font-mono" style={{ fontSize: "1.5rem", color: isLanded ? corDeTexto("#22C55E") : corDeTexto(c.hex) }}>
            <HoraRiscada original={displayOriginal} atual={displayTime}
              origClassName="font-mono text-sm font-normal line-through text-texto-2" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-xl font-bold text-white truncate cursor-pointer hover:text-[#D4A017] transition-colors"
              onClick={(e) => { e.stopPropagation(); onShowNameplate(viagem.client, viagem.destination); }}>
              {viagem.client}
            </p>
          </div>
          <div className="flex-shrink-0 text-right flex flex-col items-end">
            {mode === "admin" && (
              viagem.driver
                ? <span className="font-mono text-[10px] font-semibold text-txt-oliva truncate max-w-[80px]">{viagem.driver}</span>
                : <span className="font-mono text-[10px] text-texto-2">—</span>
            )}
            {price > 0 && !semContacto && <span className="font-mono text-sm font-bold text-[#F0D030]">€{price}</span>}
          </div>
        </div>

        {/* TLX: a hora REAL do voo pela API, num canto abaixo, mais pequena e
            rotulada — com as mesmas regras de risco (par com arrOriginal).
            A hora grande acima é a K da Talixo; esta linha é o voo. */}
        {isTLX && hasFlight && chegadaAtual && (
          <div className="px-4 -mt-0.5">
            <span className="font-mono text-xs text-texto-2">
              <Icone de={Plane} /> voo{" "}
              <HoraRiscada original={arrOriginal} atual={chegadaAtual}
                className="font-semibold text-white"
                classNameSemRisco="text-texto-2"
                origClassName="line-through text-texto-2" />
            </span>
          </div>
        )}

        {/* SEM VOO (semVoo: true do backend): selo vermelho numa linha própria, logo abaixo do nome — gestor e motorista */}
        {viagem.semVoo === true && (
          <div className="px-4 pb-1">
            <SeloSemVoo semVoo gestor={mode === "admin"} className="text-[11px] py-1" />
          </div>
        )}

        {/* 22/12: cadeirinha — bem visível com o cartão fechado, gestor e motorista (sem o campo do backend não aparece nada) */}
        <SeloCadeirinha cadeirinha={viagem.cadeirinha} />

        {/* Talixo (motorista e gestor): «INICIE NA APP TALIXO» a meio do cartão fechado, largura toda.
            Com o cartão aberto, o aviso passa para o lugar da barra de passos. */}
        {cartaoLaranja && !expanded && <AvisoTalixo className="my-2" />}

        {/* Gestor: a referência (com copiar) e o voo numa linha própria, de largura inteira, antes da barra de estados.
            O motorista nunca vê referência nem operadora. */}
        {mode === "admin" && (
          <ReferenciaCopiar referencia={viagem.referencia} voo={viagem.flight} className="px-4 pt-0.5 pb-1.5" />
        )}

        {/* Carrinho — SEMPRE visível no cartão fechado, recolha ou chegada,
            com ou sem voo (o voo abaixo é extra). Faixa completa: as 5
            etiquetas + horas, igual ao cartão expandido (fim do compact aqui).
            pt-2 compensa o carrinho que sobressai acima da linha.
            Exceção (14/12): nas viagens da Talixo, motorista e gestor, o cartão fechado não tem a linha —
            fica mais baixo e cabem mais viagens no ecrã; os passos fazem-se na app da Talixo. Aberto, a linha volta. */}
        {!expanded && !talixo && (
          <div className={cartaoLaranja ? "talixo-painel mx-3 mt-2 mb-3 rounded-xl bg-[#141414] px-2 pt-3 pb-1" : "px-4 pt-2"}>
            <LiveProgressStrip n={isDone && !isNoShowTrip ? 5 : passo.n} tsPassos={tsPassos} noShow={isNoShowTrip} horaAgendada={adjustedPickup || hora} />
          </div>
        )}

        {/* Gravar áudio — cartão fechado, SÓ motorista.
            stopPropagation: tocar no botão não pode expandir o cartão. */}
        {!expanded && aguardaAudio && mode === "driver" && (
          <div className="px-4 pb-3">
            <a
              href={urlDoAudio(viagem)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="animate-gold-pulse-forte w-full mt-3 flex flex-col items-center justify-center text-center px-4 py-4"
              style={{ borderRadius: "14px", border: "2px solid #F0D030", color: "#FFE55C", background: "linear-gradient(180deg, rgba(240,208,48,0.20), rgba(240,208,48,0.09))" }}
            >
              <span style={{ fontSize: "16px", fontWeight: 800, letterSpacing: "0.06em" }}>
                <span className="inline-flex items-center gap-2"><Icone de={Mic} /> FALTA O ÁUDIO</span>
              </span>
              <span style={{ fontSize: "11px", fontWeight: 600, color: "#C9A227" }}>
                carregar para falar com a Roberta
              </span>
            </a>
          </div>
        )}

        {/* L3-L6: Flight block (collapsed, CHEGADA only) */}
        {!expanded && hasFlight && flight && tipo === "CHEGADA" && (
          <div className={cartaoLaranja ? "talixo-painel mx-3 mb-3 rounded-xl bg-[#141414] px-3 py-2" : "px-4 pb-3 pt-1"}>
            {flight.noData ? (
              rotaVooValida ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-[#D4A017] whitespace-nowrap">{rotaOrigem}</span>
                  <span className="font-mono text-xs text-texto-2 italic">{vooNaLinhaRef ? "Dados em breve" : <><Icone de={Plane} /> {viagem.flight} · Dados em breve</>}</span>
                  <span className="font-mono text-xs font-bold text-[#D4A017] whitespace-nowrap">{rotaDestino}</span>
                </div>
              ) : (
                <p className="font-mono text-xs text-texto-2 italic">{!vooNaLinhaRef && <><Icone de={Plane} /> {viagem.flight}</>}{bandeiraEmoji && <span title={viagem.bandeira}>{vooNaLinhaRef ? "" : " "}{bandeiraEmoji}</span>}{vooNaLinhaRef ? (bandeiraEmoji ? " Dados em breve" : "Dados em breve") : " · Dados em breve"}</p>
              )
            ) : flight.cancelled ? (
              <div className="flex items-center gap-2">
                <div className="flex-1" style={{ height: "3px", borderRadius: "2px", backgroundColor: "#EF4444", opacity: 0.3 }} />
                <span className="font-mono text-[10px] text-txt-vermelho font-bold inline-flex items-center gap-1"><Icone de={CircleX} /> CANCELADO</span>
              </div>
            ) : (
              <div className="space-y-0.5 sm:space-y-1">
                {/* L1: Times — dep left, arr right (risco à Google quando alteradas) */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <HoraRiscada original={depOriginal} atual={depTime}
                      className="font-mono text-sm font-semibold text-white"
                      classNameSemRisco="font-mono text-xs text-texto-2"
                      origClassName="font-mono text-xs line-through text-texto-2" />
                  </div>
                  <div className="flex items-center gap-1">
                    <HoraRiscada original={arrOriginal} atual={chegadaAtual}
                      className="font-mono text-sm font-semibold text-white"
                      classNameSemRisco="font-mono text-xs text-texto-2"
                      origClassName="font-mono text-xs line-through text-texto-2" />
                  </div>
                </div>

                {/* L2: Flight bar — flag+IATA | progress | flag+IATA */}
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {rotaVooValida ? (
                      <span className="font-mono text-sm font-bold text-[#D4A017] whitespace-nowrap">{rotaOrigem}</span>
                    ) : (
                      <>
                        {originFlag && <span className="text-sm leading-none">{originFlag}</span>}
                        <span className="font-mono text-sm font-bold text-[#D4A017]">{depIata}</span>
                      </>
                    )}
                  </div>
                  <div className="flex-1 relative" style={{ height: "3px", borderRadius: "2px", backgroundColor: "#333" }}>
                    <div className="h-full transition-all duration-[2s] ease-in-out" style={{ width: `${Math.max(flight.progress, 2)}%`, backgroundColor: flight.color, borderRadius: "2px" }} />
                    <svg width="12" height="12" viewBox="0 0 24 24" fill={flight.color}
                      className="absolute top-1/2 -translate-y-1/2 transition-all duration-[2s] ease-in-out"
                      style={{ left: `calc(${Math.max(flight.progress, 2)}% - 6px)`, filter: "drop-shadow(0 0 2px rgba(0,0,0,.7))" }}>
                      <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" transform="rotate(90 12 12)"/>
                    </svg>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {rotaVooValida ? (
                      <span className="font-mono text-sm font-bold text-[#D4A017] whitespace-nowrap">{rotaDestino}</span>
                    ) : (
                      <>
                        <span className="text-sm leading-none">🇵🇹</span>
                        <span className="font-mono text-sm font-bold text-[#D4A017]">LIS</span>
                      </>
                    )}
                  </div>
                </div>

                {/* L4: Pickup */}
                {hora && (
                  <p className="text-center font-mono text-sm" style={{ color: "#D4A017" }}>
                    <Icone de={Car} /> Pickup:{" "}
                    <HoraRiscada original={pickupOriginal} atual={adjustedPickup || hora}
                      origClassName="line-through text-texto-2" />
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Non-flight cards: just pickup below name */}
        {!expanded && (!hasFlight || !flight || tipo !== "CHEGADA") && hora && (
          <div className="px-4 pb-2" />
        )}
      </div>

      {/* ════════════════════════════════════════════════ */}
      {/*  EXPANDED VIEW (animated)                       */}
      {/* ════════════════════════════════════════════════ */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className={cartaoLaranja ? "overflow-hidden talixo-painel mx-2 mb-2 rounded-xl bg-[#141414]" : "overflow-hidden"}
          >
            {/* ── Trip details (expanded only) ── */}
            <div className="px-4 py-2.5 border-t border-[#2A2A2A] flex items-center gap-2 flex-wrap">
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${c.bg} ${c.text}`}>{tipoNoCartao(tipo)}</span>
              {viagem.pax && <span className="text-xs font-mono text-[#D0D0D0]">{viagem.pax} pax</span>}
              {viagem.bags && <span className="text-xs font-mono text-texto-2">{viagem.bags} bag</span>}
              {viagem.notes && <span className="text-[10px] text-texto-2 truncate max-w-[200px]">{viagem.notes}</span>}
            </div>

            {/* ── Flight block — CHEGADA with flight only ── */}
            {hasFlight && flight && tipo === "CHEGADA" && (
              <div className="px-4 py-3 border-t border-[#2A2A2A]" style={{ backgroundColor: `${c.hex}06` }}>
                {flight.noData ? (
                  <div className="flex items-center gap-3">
                    {rotaVooValida ? (
                      <span className="font-mono text-xs font-bold whitespace-nowrap" style={{ color: corDeTexto(c.hex) }}>{rotaOrigem}</span>
                    ) : (
                      <span className="text-xl leading-none" title={viagem.bandeira || undefined}>{bandeiraEmoji || <Icone de={Plane} className="text-texto-2" />}</span>
                    )}
                    <div className="flex-1">
                      <p className="text-center mb-1.5">{mode === "admin" ? <VooLink voo={viagem.flight} className="text-sm" /> : <a href={`https://www.google.com/search?q=flight+${encodeURIComponent(viagem.flight)}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="font-mono text-sm text-amber-400 hover:text-amber-300 font-bold underline cursor-pointer">{viagem.flight}</a>}</p>
                      <p className="text-center font-mono text-[11px] italic font-medium text-[#E0E0E0]"><Icone de={Plane} /> Acompanhamento do voo activa em breve</p>
                    </div>
                    <div className="text-center min-w-[48px]">
                      {rotaVooValida ? (
                        <p className="font-mono text-xs font-bold whitespace-nowrap" style={{ color: corDeTexto(c.hex) }}>{rotaDestino}</p>
                      ) : (
                        <>
                          <p className="text-xl leading-none mb-1">🇵🇹</p>
                          <p className="font-mono text-xs font-bold" style={{ color: corDeTexto(c.hex) }}>LIS</p>
                        </>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    {/* ETA big time + flight number */}
                    <div className="flex items-center justify-center gap-2 mb-2">
                      {mode === "admin" ? (
                        <VooLink voo={viagem.flight} className="text-sm" />
                      ) : (
                        <a href={`https://www.google.com/search?q=flight+${encodeURIComponent(viagem.flight)}`}
                          target="_blank" rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="font-mono text-sm text-amber-400 hover:text-amber-300 font-bold underline cursor-pointer">
                          {viagem.flight}
                        </a>
                      )}
                      {depDelayMin > 0 && (
                        <span className="bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded text-xs font-mono font-bold">+{depDelayMin}min partida</span>
                      )}
                    </div>
                    <p className="flex items-center justify-center gap-1 font-mono text-[10px] mb-3" style={{ color: corDeTexto(flight.color) }}>
                      {flight.statusIcone === "cancelado" && <Icone de={CircleX} />}
                      {flight.statusIcone === "aterrou" && <Icone de={CircleCheck} />}
                      {flight.statusText}
                    </p>

                    {/* Compact: times + bar + times in one horizontal block */}
                    <div className="space-y-0.5">
                      {/* Times row — risco à Google quando alteradas */}
                      <div className="flex items-center justify-between">
                        <div>
                          <HoraRiscada original={depOriginal} atual={depTime}
                            className="font-mono text-xs text-white font-semibold"
                            classNameSemRisco="font-mono text-xs text-texto-2"
                            origClassName="font-mono text-xs line-through text-texto-2" />
                          <p className="font-mono text-[8px] text-texto-2 uppercase">Decolagem</p>
                        </div>
                        <div className="text-right">
                          <HoraRiscada original={arrOriginal} atual={chegadaAtual}
                            className="font-mono text-xs text-white font-semibold"
                            classNameSemRisco="font-mono text-xs text-texto-2"
                            origClassName="font-mono text-xs line-through text-texto-2" />
                          <p className="font-mono text-[8px] text-texto-2 uppercase text-right">Aterragem</p>
                        </div>
                      </div>

                      {/* Flight bar — same as minimised */}
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 flex-shrink-0">
                          {rotaVooValida ? (
                            <span className="font-mono text-sm font-bold text-[#D4A017] whitespace-nowrap">{rotaOrigem}</span>
                          ) : (
                            <>
                              {originFlag && <span className="text-sm leading-none">{originFlag}</span>}
                              <span className="font-mono text-sm font-bold text-[#D4A017]">{depIata}</span>
                            </>
                          )}
                        </div>
                        <div className="flex-1 relative cursor-pointer" style={{ height: "3px", borderRadius: "2px", backgroundColor: "#333" }}
                          onClick={() => viagem.flight && window.open(mode === "admin" && urlVoo(viagem.flight) ? urlVoo(viagem.flight) : `https://www.google.com/search?q=flight+${encodeURIComponent(viagem.flight)}`, "_blank", "noopener")}>
                          {!flight.cancelled && (
                            <>
                              <div className="h-full transition-all duration-[2s] ease-in-out" style={{ width: `${Math.max(flight.progress, 2)}%`, backgroundColor: flight.color, borderRadius: "2px" }} />
                              <svg width="14" height="14" viewBox="0 0 24 24" fill={flight.color}
                                className="absolute top-1/2 -translate-y-1/2 transition-all duration-[2s] ease-in-out"
                                style={{ left: `calc(${Math.max(flight.progress, 2)}% - 7px)`, filter: "drop-shadow(0 1px 3px rgba(0,0,0,.5))" }}>
                                <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" transform="rotate(90 12 12)"/>
                              </svg>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1 flex-shrink-0">
                          {rotaVooValida ? (
                            <span className="font-mono text-sm font-bold text-[#D4A017] whitespace-nowrap">{rotaDestino}</span>
                          ) : (
                            <>
                              <span className="text-sm leading-none">🇵🇹</span>
                              <span className="font-mono text-sm font-bold text-[#D4A017]">LIS</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {(viagem.depTerminal || viagem.arrTerminal) && (
                      <div className="flex justify-between font-mono text-[10px] text-texto-2 mt-1 px-1">
                        {viagem.depTerminal && <span>T{viagem.depTerminal}</span>}
                        {viagem.arrTerminal && <span>T{viagem.arrTerminal}</span>}
                      </div>
                    )}

                    {/* Pickup time */}
                    <div className="mt-1 pt-1 border-t border-[#2A2A2A]/50 text-center">
                      <span className="font-mono text-xs" style={{ color: "#D4A017" }}>
                        <Icone de={Car} /> Pickup:{" "}
                        <HoraRiscada original={pickupOriginal} atual={adjustedPickup || hora}
                          origClassName="line-through text-texto-2" />
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ── Route: Origin + Destination — clickable to copy, real icons ── */}
            <div className="px-5 py-4 border-t border-[#2A2A2A] space-y-4">
              {/* Origin */}
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-[#F0D030] mb-1.5">{tipo === "CHEGADA" ? "Origem — Aeroporto" : "Origem — Recolha"}</p>
                <button type="button" onClick={() => copyWithToast(viagem.origin)} className="text-left w-full active:opacity-70 transition-opacity">
                  {originLoc.name && <p className="text-base font-bold text-white">{originLoc.name}</p>}
                  <p className="text-sm text-[#E5E5E5]">{originLoc.addr}</p>
                </button>
                <div className="grid grid-cols-2 gap-2.5 mt-3">
                  <a href={getMapUrl(viagem.origin, viagem.coordsOrigem)} target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2.5 h-14 rounded-xl bg-[#4285f4]/10 border border-[#4285f4]/20 text-[#4285f4] font-mono text-base font-bold active:bg-[#4285f4]/20 transition-colors">
                    <MapsIcon /> Google Maps
                  </a>
                  <a href={getWazeUrl(viagem.origin, viagem.coordsOrigem)} target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2.5 h-14 rounded-xl bg-[#35c5f0]/10 border border-[#35c5f0]/20 text-[#35c5f0] font-mono text-base font-bold active:bg-[#35c5f0]/20 transition-colors">
                    <WazeIcon /> Waze
                  </a>
                </div>
              </div>
              {/* Destination */}
              {viagem.destination && (
                <div>
                  <p className="font-mono text-xs uppercase tracking-wider text-[#F0D030] mb-1.5">{tipo === "RECOLHA" && temAeroporto(viagem.destination) ? "Destino — Aeroporto" : "Destino"}</p>
                  <button type="button" onClick={() => copyWithToast(viagem.destination)} className="text-left w-full active:opacity-70 transition-opacity">
                    {destLoc.name && <p className="text-base font-bold text-white">{destLoc.name}</p>}
                    <p className="text-sm text-[#E5E5E5]">{destLoc.addr}</p>
                  </button>
                  <div className="grid grid-cols-2 gap-2.5 mt-3">
                    <a href={getMapUrl(viagem.destination, viagem.coordsDestino)} target="_blank" rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2.5 h-14 rounded-xl bg-[#4285f4]/10 border border-[#4285f4]/20 text-[#4285f4] font-mono text-base font-bold active:bg-[#4285f4]/20 transition-colors">
                      <MapsIcon /> Google Maps
                    </a>
                    <a href={getWazeUrl(viagem.destination, viagem.coordsDestino)} target="_blank" rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2.5 h-14 rounded-xl bg-[#35c5f0]/10 border border-[#35c5f0]/20 text-[#35c5f0] font-mono text-base font-bold active:bg-[#35c5f0]/20 transition-colors">
                      <WazeIcon /> Waze
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* ── Carrinho completo — SEMPRE, entre a rota e as acções ── */}
            <div className="border-t border-[#2A2A2A] px-4 pt-1 pb-2">
              <LiveProgressStrip n={isDone && !isNoShowTrip ? 5 : passo.n} tsPassos={tsPassos} noShow={isNoShowTrip} horaAgendada={adjustedPickup || hora} />
            </div>

            {/* ── Actions ── */}
            <div className="border-t border-[#2A2A2A] bg-[#111111] px-5 py-4 space-y-3">
              {/* Phone — click to copy */}
              {telCliente && (
                <button type="button" onClick={() => copyWithToast(`+${telCliente.replace(/\D/g, "")}`)}
                  className="w-full h-14 rounded-xl bg-[#1A1A1A] border border-[#2A2A2A] font-mono text-base text-[#E5E5E5] active:bg-[#2A2A2A] transition-colors flex items-center justify-center gap-2.5">
                  <PhoneIcon /> +{telCliente.replace(/\D/g, "")}
                </button>
              )}

              {/* WhatsApp + SMS — smart templates (fora na cancelada do motorista) */}
              {telCliente && <div className="grid grid-cols-2 gap-2.5">
                {viagem.phone && (
                  <button type="button" onClick={() => {
                    const drv = driverNameProp || viagem.driver || "o motorista";
                    registarContacto("whatsapp");
                    window.open(generateDriverWhatsAppURL(viagem, drv), "_blank");
                  }}
                    className={`flex items-center justify-center gap-2.5 h-14 rounded-xl font-mono text-base font-bold transition-colors ${
                      waHora
                        ? "bg-[#25d366]/25 border border-[#25d366]/60 text-[#25d366]"
                        : "bg-[#25d366]/10 border border-[#25d366]/20 text-[#25d366] active:bg-[#25d366]/20"
                    }`}>
                    <WhatsAppIcon /> WhatsApp
                  </button>
                )}
                {viagem.phone && (
                  <button type="button" onClick={() => {
                    const drv = driverNameProp || viagem.driver || "o motorista";
                    registarContacto("sms");
                    window.open(generateDriverSmsURL(viagem, drv), "_blank");
                  }}
                    className="flex items-center justify-center gap-2.5 h-14 rounded-xl bg-[#8B9DAF]/10 border border-[#8B9DAF]/20 text-txt-ardosia font-mono text-base font-bold active:bg-[#8B9DAF]/20 transition-colors">
                    <SmsIcon /> SMS
                  </button>
                )}
              </div>}

              {/* Registo do contacto — só existe se houver registo; sem espaço reservado */}
              {telCliente && waHora && (
                <p className="font-mono text-[11px] text-[#25d366]/80 text-center -mt-1">
                  Cliente contactado · {waHora}
                </p>
              )}

              {/* Gravar áudio — cartão aberto, SÓ motorista.
                  Repetido aqui para o botão não desaparecer ao expandir. */}
              {aguardaAudio && mode === "driver" && (
                <a
                  href={urlDoAudio(viagem)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="animate-gold-pulse-forte w-full flex flex-col items-center justify-center text-center px-4 py-4"
                  style={{ borderRadius: "14px", border: "2px solid #F0D030", color: "#FFE55C", background: "linear-gradient(180deg, rgba(240,208,48,0.20), rgba(240,208,48,0.09))" }}
                >
                  <span style={{ fontSize: "16px", fontWeight: 800, letterSpacing: "0.06em" }}>
                    <span className="inline-flex items-center gap-2"><Icone de={Mic} /> FALTA O ÁUDIO</span>
                  </span>
                  <span style={{ fontSize: "11px", fontWeight: 600, color: "#C9A227" }}>
                    carregar para falar com a Roberta
                  </span>
                </a>
              )}

              {/* Admin-only: driver selector + dispatch */}
              {mode === "admin" && extraGestor}
              {mode === "admin" && drivers && onSetDriver && (
                <select value={viagem.driver ?? ""} onChange={(e) => onSetDriver(cardId, e.target.value)}
                  className="w-full h-14 bg-black/50 border border-[#2A2A2A] rounded-xl px-4 font-mono text-base text-white/90 focus:outline-none focus:border-[#F0D030]/40">
                  <option value="">Atribuir motorista...</option>
                  {drivers.map((d) => <option key={d.name} value={d.name}>{d.name}{d.viatura ? ` · ${d.viatura}` : ""}</option>)}
                </select>
              )}
              {mode === "admin" && onDispatch && (
                <button type="button" onClick={() => onDispatch(cardId, grupoTipo(tipo), viagem.client, lang, viagem.origin, hora)}
                  className="w-full h-14 rounded-xl border transition-colors font-mono text-base font-bold"
                  style={{ backgroundColor: `${c.hex}1A`, color: corDeTexto(c.hex), borderColor: `${c.hex}33` }}>
                  <span className="inline-flex items-center gap-2"><Icone de={Zap} /> Enviar Template Motorista</span>
                </button>
              )}

              {/* Swipe bar — both driver and admin modes.
                  CANCELADA / NO_SHOW: viagem encerrada — nada de swipe nem "Parabéns". */}
              {isCancelada ? (
                <div className="w-full rounded-2xl py-5 px-4 text-center space-y-1.5"
                  style={{ background: "#1A1414", border: "1px solid rgba(244,204,204,0.35)" }}>
                  <SeloDesfecho desfecho="cancelada" className="text-xs" />
                  <p className="text-xs text-texto-2 font-mono">Viagem cancelada — já não se faz</p>
                </div>
              ) : isNoShowTrip ? (
                /* Caixa clicável — tocar abre o formulário de provas (driver E admin).
                   O registerNoShow do GAS reutiliza a pasta, anexar depois é seguro. */
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setNoShowOpen(true)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setNoShowOpen(true); }}
                  className="w-full rounded-2xl py-5 px-4 text-center space-y-1 cursor-pointer active:opacity-80 transition-opacity"
                  style={{ background: "#1A1414", border: "1px solid rgba(239,68,68,0.25)" }}
                >
                  <p className="text-base font-bold text-txt-vermelho flex items-center justify-center gap-1.5"><Icone de={Ban} /> Cliente não compareceu</p>
                  <p className="text-xs text-texto-2 font-mono">Viagem encerrada como no-show</p>
                  <p className="text-[10px] text-txt-vermelho font-mono flex items-center justify-center gap-1"><Icone de={Paperclip} /> tocar para anexar provas</p>
                </div>
              ) : cartaoLaranja && mode === "driver" ? (
                /* Motorista: no lugar da barra de passos, o aviso. Tocar ou arrastar aqui vibra e volta o ecrã de paragem. */
                <AvisoTalixo zona className="-mx-5 w-[calc(100%+2.5rem)]" onPointerDown={tocouNaZonaDosPassos} />
              ) : passosNaTalixo ? null : cartaoLaranja && !redeAberta ? (
                /* Gestor: o aviso; a barra só atrás de «A sincronização falhou?» + confirmação */
                <>
                  <AvisoTalixo className="-mx-5 w-[calc(100%+2.5rem)]" />
                  {redeConfirmar ? (
                    <div data-testid="talixo-rede-confirmar" role="alertdialog" aria-labelledby={`rede-${cardId}`}
                      className="rounded-xl border border-[#EF4444]/50 bg-[#1A1111] px-4 py-3 text-center space-y-3">
                      <p id={`rede-${cardId}`} className="text-sm font-bold text-white">Tem a certeza? Isto muda a viagem no sistema</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => setRedeConfirmar(false)}
                          className="h-11 rounded-lg border border-[#3A3A3A] font-mono text-xs font-bold text-[#D0D0D0]">
                          Cancelar
                        </button>
                        <button type="button" onClick={() => { setRedeConfirmar(false); setRedeAberta(true); }}
                          className="h-11 rounded-lg bg-[#EF4444] font-mono text-xs font-bold text-white">
                          Sim, mostrar a barra
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center">
                      <button type="button" data-testid="talixo-rede-abrir" onClick={() => setRedeConfirmar(true)}
                        className="font-mono text-[11px] text-texto-2 underline underline-offset-2 px-2 py-1">
                        A sincronização falhou?
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                {talixo && mode === "admin" && !isDone && (
                  <p data-testid="talixo-rede-seguranca" className="text-[11px] font-mono text-[#F0D030]/90 text-center leading-snug">
                    Talixo: os passos vêm da app da Talixo. Use esta barra só se a sincronização falhar.
                  </p>
                )}
                <SwipeBar
                  tripId={cardId}
                  rowIndex={viagem.rowIndex ?? ""}
                  initialStatus={viagem.statusMotorista || viagem.status}
                  origin={viagem.origin}
                  destination={viagem.destination}
                  coordsOrigem={viagem.coordsOrigem}
                  coordsDestino={viagem.coordsDestino}
                  onPasso={mode === "driver" && onPasso ? (passo) => onPasso(viagem, passo) : undefined}
                  onStatusChange={(newStatus) => {
                    if (newStatus === "FINALIZADO") onDarBaixa(viagem.id, viagem.rowIndex ?? "", cardId);
                    onRefresh?.();
                  }}
                />
                </>
              )}

              {/* Admin: um só botão — janela Cancelar e avisar / Cancelar sem avisar /
                  No-show (funciona em viagens já concluídas, para corrigir enganos).
                  Motorista: o fluxo de provas do no-show, como antes. */}
              {mode === "admin" && onCancelar ? (
                !isCancelada && (
                  <button type="button" onClick={() => onCancelar(viagem)}
                    className="w-full h-12 rounded-xl bg-transparent border border-[#EF4444]/30 text-[#EF4444] font-mono text-sm font-bold hover:bg-[#EF4444]/15 active:bg-[#EF4444]/20 transition-colors">
                    <span className="inline-flex items-center gap-1.5"><Icone de={Ban} /> Cancelar / No-show</span>
                  </button>
                )
              ) : (
                !isDone && !encerrada && (
                  <button type="button" onClick={() => setNoShowOpen(true)}
                    className="w-full h-12 rounded-xl bg-transparent border border-[#EF4444]/30 text-[#EF4444] font-mono text-sm font-bold hover:bg-[#EF4444]/15 active:bg-[#EF4444]/20 transition-colors">
                    <span className="inline-flex items-center gap-1.5"><Icone de={Ban} /> Cliente No-Show</span>
                  </button>
                )
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Talixo (motorista): ecrã de paragem */}
      {paragem && comParagem && <ParagemTalixo onEntendi={entendiParagem} />}

      {/* No-Show Modal */}
      <NoShowModal
        isOpen={noShowOpen}
        tripId={cardId}
        clientName={viagem.client}
        driverName={driverNameProp || viagem.driver || ""}
        gasUrl={HUB_CENTRAL_URL}
        date={viagem.flightDate}
        onClose={() => setNoShowOpen(false)}
        onSubmit={(id) => {
          // Folha = fonte de verdade: persistir NO_SHOW via marcarNoShow.
          // Nunca "completar" aqui — escreveria CONCLUIDA por cima do no-show.
          // Sessão recusada ({ok:false, motivo:"sessao"}): nada se marca aqui como no-show
          // (a app do motorista volta à senha).
          const rowIndex = String(viagem.rowIndex ?? "").trim();
          if (rowIndex && mode === "admin") {
            // Gestor: exactamente como antes (o crachá da gestão nunca é recusado com «sessao»)
            fetch(`${HUB_CENTRAL_URL}?action=marcarNoShow&rowIndex=${encodeURIComponent(rowIndex)}&t=${Date.now()}${crachaParam()}`, { redirect: "follow" })
              .catch((err) => console.error("marcarNoShow error:", err))
              .finally(() => { onRefresh?.(); });
            if (onNoShow) onNoShow(id);
            return;
          }
          if (rowIndex && onPasso) {
            onPasso(viagem, "NO_SHOW");
            if (onNoShow) onNoShow(id);
            return;
          }
          if (rowIndex) {
            fetch(`${HUB_CENTRAL_URL}?action=marcarNoShow&rowIndex=${encodeURIComponent(rowIndex)}&t=${Date.now()}${crachaParam()}`, { redirect: "follow" })
              .then((r) => r.json().catch(() => null))
              .then((json) => {
                if (avisarSeRecusada(json)) return;
                if (onNoShow) onNoShow(id);
                onRefresh?.();
              })
              .catch((err) => {
                console.error("marcarNoShow error:", err);
                if (onNoShow) onNoShow(id);
                onRefresh?.();
              });
            return;
          }
          if (onNoShow) onNoShow(id);
          else onDarBaixa(viagem.id, "", id);
        }}
      />
    </motion.div>
    </MotionConfig>
  );
}
