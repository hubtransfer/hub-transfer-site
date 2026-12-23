"use client";

import Icone from "@/components/shared/Icone";
import { corDeTexto } from "@/lib/coresTexto";
import { useState, useRef, useCallback, useEffect } from "react";
import { CheckCircle, Target, MapPin, Check } from "lucide-react";
import { HUB_CENTRAL_URL } from "@/lib/trips";
import { crachaParam } from "@/lib/cracha";
import { avisarSeRecusada } from "@/lib/motoristaSessao";
import { prepararPosicao } from "@/lib/posicao";
import type { PassoBarra } from "@/lib/passos";

type TripStatus = "PENDENTE" | "A_CAMINHO" | "NO_LOCAL" | "EM_VIAGEM" | "FINALIZADO";

interface SwipeBarProps {
  tripId: string;
  rowIndex: string;
  initialStatus?: string;
  origin?: string;
  destination?: string;
  coordsOrigem?: string;
  coordsDestino?: string;
  onStatusChange?: (newStatus: TripStatus) => void;
  /** App do motorista (23/12): o passo entra na fila do telemóvel, o ecrã avança logo e a gravação segue por trás
   *  (src/lib/passos.ts). Sem isto (gestor), a barra faz como sempre: pede o GPS, grava, espera e só depois avança. */
  onPasso?: (passo: PassoBarra) => void;
}

/** Haversine distance in meters */
function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function isAirport(text: string): boolean {
  return /aeroporto|airport|aeropuerto|aéroport|flughafen/i.test(text || "");
}

const STEPS: { from: TripStatus; to: TripStatus; label: string; color: string; textColor: string }[] = [
  { from: "PENDENTE",   to: "A_CAMINHO",  label: "Arraste ao sair para o cliente",  color: "#BDBDBD", textColor: "text-texto-2" },
  { from: "A_CAMINHO",  to: "NO_LOCAL",   label: "Arraste para confirmar chegada",  color: "#D4A017", textColor: "text-texto-2" },
  { from: "NO_LOCAL",   to: "EM_VIAGEM",  label: "Arraste quando o cliente entrar", color: "#3B82F6", textColor: "text-txt-azul" },
  { from: "EM_VIAGEM",  to: "FINALIZADO", label: "Arraste ao chegar no destino",    color: "#22C55E", textColor: "text-txt-verde" },
];

const THRESHOLD = 0.85;
const DOT_COUNT = 12;

function getGPS(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) { resolve(null); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

/** false só quando o HUB-Central recusou o crachá ({ok:false, motivo:"sessao"}): a barra não avança. */
async function sendStatus(rowIndex: string, status: string, lat?: number, lng?: number): Promise<boolean> {
  try {
    const timestamp = new Date().toISOString();
    const url = `${HUB_CENTRAL_URL}?action=updateDriverStatus&rowIndex=${encodeURIComponent(rowIndex)}&status=${encodeURIComponent(status)}&lat=${lat ?? ""}&lng=${lng ?? ""}&timestamp=${encodeURIComponent(timestamp)}&t=${Date.now()}${crachaParam()}`;
    const res = await fetch(url, { redirect: "follow" });
    let json: unknown = null;
    try { json = await res.json(); } catch { /* resposta sem JSON: como antes */ }
    if (avisarSeRecusada(json)) return false;
  } catch (err) {
    console.error("[SwipeBar] sendStatus error:", err);
  }
  return true;
}

function mapInitialStatus(s: string): TripStatus {
  const u = (s || "").toUpperCase().replace(/[_\s]+/g, "_");
  if (u === "FINALIZADO" || u === "CONCLUIDA" || u.includes("FINALIZOU")) return "FINALIZADO";
  if (u.includes("EM_VIAGEM")) return "EM_VIAGEM";
  if (u.includes("NO_LOCAL") || u.includes("CHEGOU")) return "NO_LOCAL";
  if (u.includes("A_CAMINHO")) return "A_CAMINHO";
  return "PENDENTE";
}

/* Plane SVG pointing right (flat/minimal) */
const PlaneIcon = ({ size = 22, color = "#fff" }: { size?: number; color?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
    <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" transform="rotate(90 12 12)"/>
  </svg>
);

export default function SwipeBar({ tripId, rowIndex, initialStatus, origin, destination, coordsOrigem, coordsDestino, onStatusChange, onPasso }: SwipeBarProps) {
  const [status, setStatus] = useState<TripStatus>(() => mapInitialStatus(initialStatus || ""));
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [sending, setSending] = useState(false);
  const [flash, setFlash] = useState(false);
  const [gpsBlocked, setGpsBlocked] = useState(false);
  const [distanceConfirm, setDistanceConfirm] = useState<{ dist: number; cb: () => void } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);
  const dragXRef = useRef(0); // onde está o dedo AGORA: num telemóvel lento o último movimento ainda podia não estar desenhado ao largar
  const widthRef = useRef(0);

  const stepIdx = STEPS.findIndex((s) => s.from === status);
  const step = stepIdx >= 0 ? STEPS[stepIdx] : null;
  const isDone = status === "FINALIZADO";

  useEffect(() => {
    setStatus(mapInitialStatus(initialStatus || ""));
  }, [initialStatus]);

  // Request GPS permission on mount
  const imediato = !!onPasso;
  useEffect(() => {
    if (imediato) {
      let vivo = true;
      void prepararPosicao().then((ok) => { if (vivo) setGpsBlocked(!ok); });
      return () => { vivo = false; };
    }
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        () => setGpsBlocked(false),
        () => setGpsBlocked(true),
        { enableHighAccuracy: false, timeout: 5000 }
      );
    }
  }, [imediato]);

  const ultimoPassoRef = useRef(0);
  const onStart = useCallback((clientX: number) => {
    if (Date.now() - ultimoPassoRef.current < 500) return; // toque duplo: o avião ainda está a voltar ao início
    if (!step || sending || isDone) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    widthRef.current = rect.width - 48;
    startXRef.current = clientX;
    dragXRef.current = 0;
    setDragging(true);
  }, [step, sending, isDone]);

  const onMove = useCallback((clientX: number) => {
    if (!dragging) return;
    dragXRef.current = Math.max(0, Math.min(clientX - startXRef.current, widthRef.current));
    setDragX(dragXRef.current);
  }, [dragging]);

  const doConfirm = useCallback(async () => {
    if (!step) return;
    if (onPasso) {
      if (Date.now() - ultimoPassoRef.current < 500) return;
      ultimoPassoRef.current = Date.now();
      setStatus(step.to);
      onPasso(step.to as PassoBarra);
      try { navigator.vibrate?.(200); } catch { /* */ }
      setFlash(true);
      setTimeout(() => setFlash(false), 400);
      return;
    }
    setSending(true);
    try { navigator.vibrate?.(200); } catch { /* */ }
    setFlash(true);
    setTimeout(() => setFlash(false), 400);
    const coords = await getGPS();
    const aceite = await sendStatus(rowIndex, step.to, coords?.lat, coords?.lng);
    if (!aceite) { setSending(false); return; } // sessão recusada: nada avança (a app do motorista volta à senha)
    setStatus(step.to);
    onStatusChange?.(step.to);
    setSending(false);
  }, [step, rowIndex, onStatusChange, onPasso]);

  const onEnd = useCallback(async () => {
    if (!dragging || !step) { setDragging(false); setDragX(0); return; }
    setDragging(false);
    const pct = dragXRef.current / widthRef.current;

    if (pct >= THRESHOLD) {
      // Distance validation for NO_LOCAL and FINALIZADO
      // (We don't have reference coords from backend, so this is a soft check)
      // For now, proceed directly — distance check requires coords in origin/destination fields
      await doConfirm();
    }
    setDragX(0);
  }, [dragging, step, doConfirm]);

  // Touch
  const onTouchStart = useCallback((e: React.TouchEvent) => onStart(e.touches[0].clientX), [onStart]);
  const onTouchMove = useCallback((e: React.TouchEvent) => onMove(e.touches[0].clientX), [onMove]);
  const onTouchEnd = useCallback(() => onEnd(), [onEnd]);

  // Mouse
  const onMouseDown = useCallback((e: React.MouseEvent) => { e.preventDefault(); onStart(e.clientX); }, [onStart]);
  useEffect(() => {
    if (!dragging) return;
    const move = (e: MouseEvent) => onMove(e.clientX);
    const up = () => onEnd();
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
  }, [dragging, onMove, onEnd]);

  const pct = widthRef.current > 0 ? dragX / widthRef.current : 0;
  const activeColor = step?.color || "#D4A017";

  // Done state
  if (isDone) {
    return (
      <div className="w-full rounded-2xl py-5 px-4 text-center space-y-2" style={{ background: "linear-gradient(135deg, #1A1A0A 0%, #1A1500 100%)", border: "1px solid rgba(212,160,23,0.2)" }}>
        <CheckCircle className="w-10 h-10 text-green-400 mx-auto animate-[scaleIn_0.3s_ease]" />
        <p className="text-lg font-bold text-amber-400">Viagem concluída com sucesso!</p>
        <div className="flex items-center justify-center gap-1.5">
          <Target className="w-5 h-5 text-amber-400" />
          <span className="text-sm text-gray-300">Parabéns pelo seu empenho!</span>
        </div>
      </div>
    );
  }

  if (!step) return null;

  const showGpsBanner = gpsBlocked && !isDone;

  return (
    <div className="space-y-1.5">
      {/* GPS blocked banner */}
      {showGpsBanner && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2 text-center">
          <p className="text-xs text-amber-400 font-mono"><Icone de={MapPin} /> Localização necessária para confirmar viagens. Active o GPS.</p>
        </div>
      )}
      {/* Bar */}
      <div ref={containerRef} className="relative w-full h-12 rounded-full select-none overflow-hidden"
        style={{
          backgroundColor: "#111",
          border: `1px solid ${flash ? activeColor : "rgba(100,100,100,0.3)"}`,
          transition: "border-color 0.4s",
          boxShadow: flash ? `0 0 20px ${activeColor}40` : "none",
        }}>

        {/* Dotted track */}
        <div className="absolute inset-0 flex items-center justify-evenly px-6 pointer-events-none">
          {Array.from({ length: DOT_COUNT }).map((_, i) => {
            const dotPct = (i + 1) / DOT_COUNT;
            const isLit = pct >= dotPct;
            return (
              <div key={i} className="w-2 h-2 rounded-full transition-all duration-150"
                style={{ backgroundColor: isLit ? activeColor : "#6B6B6B", opacity: 1 }} />
            );
          })}
        </div>

        {/* Draggable plane thumb */}
        <div
          className="absolute top-1 left-1 w-10 h-10 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing"
          style={{
            backgroundColor: activeColor,
            transform: `translateX(${dragX}px)${dragging ? " scale(1.1)" : ""}`,
            transition: dragging ? "none" : "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
            boxShadow: `0 0 12px ${activeColor}40`,
            opacity: sending ? 0.6 : 1,
          }}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onMouseDown={onMouseDown}
        >
          {sending ? (
            <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <PlaneIcon size={20} color="#fff" />
          )}
        </div>

        {/* Right target indicator */}
        {!dragging && !sending && (
          <div className="absolute right-3 inset-y-0 flex items-center pointer-events-none">
            <div className="w-8 h-8 rounded-full border-2 border-dashed flex items-center justify-center" style={{ borderColor: `${activeColor}99` }}>
              <span className="text-xs font-bold" style={{ color: corDeTexto(activeColor) }}>→</span>
            </div>
          </div>
        )}

        {/* Near-complete hint */}
        {pct >= THRESHOLD && dragging && (
          <div className="absolute right-3 inset-y-0 flex items-center pointer-events-none">
            <div className="w-8 h-8 rounded-full flex items-center justify-center animate-pulse" style={{ backgroundColor: `${activeColor}30` }}>
              <span className="text-white flex"><Icone de={Check} /></span>
            </div>
          </div>
        )}
      </div>

      {/* Label below bar */}
      <p className={`text-center text-sm font-mono transition-all duration-300 ${step.textColor}`}>
        {sending ? "A enviar..." : step.label}
      </p>
    </div>
  );
}
