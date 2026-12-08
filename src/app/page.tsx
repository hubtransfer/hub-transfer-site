"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Menu, X, Phone, Mail, MapPin, Facebook, Instagram, ExternalLink, ArrowRight, ChevronDown, Crosshair, Radar, Headphones, Radio, BellRing, MessageSquareOff, Lock, Clock, ShieldCheck, Users, Car, Zap, Map } from "lucide-react";
import Script from "next/script";
import Image from "next/image";
import PhoneInput from "@/components/PhoneInput";
import { pedirValor } from "@/components/reserva/api";
import { TEXTOS_GAVETA } from "@/lib/reserva/textos-gaveta";
import { CAMPOS_GOOGLE, ehAeroporto, escolhaDoSitio, procurarSitio, type SitioGoogle } from "@/lib/reserva/google";
import { COD_RE, DESTINOS_CHAT, prefillChat, LIMITES, sentidoDe, validarPedido, type Campo, type ErroCampo, type Lugar, type PedidoReserva, type Resposta } from "@/lib/reserva/contrato";
import { guardarPedido, guardarRegresso, lerRegresso } from "@/lib/reserva/guarda";
import { COMPANY } from "@/lib/constants";
import { getLandingT, type LandingLang } from "@/lib/landing-translations";
import { FEATURED_REVIEW, GRID_REVIEWS, LANG_NAMES, GOOGLE_PROFILE_URL, siteLangToReviewLang, type ReviewItem } from "@/lib/reviews";
// import ThemeToggle, { useTheme } from "@/components/ThemeToggle";

const LANGS: LandingLang[] = ["EN", "PT", "ES", "FR", "IT"];

/* A língua do início (05/11/2026): o endereço (/?lang=pt), depois a escolha
   guardada (ao carregar numa bandeira ou ao abrir uma página da política),
   depois o inglês. Nunca pela língua do browser nem pelo país. */
const LANG_KEY = "hub-lang";
function langValida(v: string | null): LandingLang | null {
  const u = (v || "").toUpperCase();
  return (LANGS as string[]).includes(u) ? (u as LandingLang) : null;
}

/* O rodapé na língua escolhida. Nomes próprios e contactos ficam como estão. */
const RODAPE: Record<LandingLang, {
  frase: string; servicos: string; lista: string[]; contacto: string; legal: string;
  privacidade: string; termos: string; espera: string; reclamacoes: string; area: string; direitos: string; licenca: string;
}> = {
  PT: {
    frase: "Serviço premium de transfers em Lisboa e na região.",
    servicos: "Serviços",
    lista: ["Transfers Aeroporto", "Transfers Hotel", "Tours Privados", "Transfers Restaurante", "Serviço Corporativo"],
    contacto: "Contacto", legal: "Legal",
    privacidade: "Política de Privacidade", termos: "Termos e Condições", espera: "Política de Espera",
    reclamacoes: "Livro de Reclamações", area: "Área Reservada (Parceiros)",
    direitos: "Todos os direitos reservados", licenca: "Licenciado pelo Turismo de Portugal",
  },
  EN: {
    frase: "Premium transfer service in Lisbon and the surrounding region.",
    servicos: "Services",
    lista: ["Airport transfers", "Hotel transfers", "Private tours", "Restaurant transfers", "Corporate service"],
    contacto: "Contact", legal: "Legal",
    privacidade: "Privacy Policy", termos: "Terms and Conditions", espera: "Waiting Policy",
    reclamacoes: "Livro de Reclamações (Complaints Book)", area: "Restricted Area (Partners)",
    direitos: "All rights reserved", licenca: "Licensed by Turismo de Portugal",
  },
  ES: {
    frase: "Servicio premium de traslados en Lisboa y su región.",
    servicos: "Servicios",
    lista: ["Traslados al aeropuerto", "Traslados al hotel", "Tours privados", "Traslados a restaurantes", "Servicio corporativo"],
    contacto: "Contacto", legal: "Legal",
    privacidade: "Política de privacidad", termos: "Términos y condiciones", espera: "Política de Espera",
    reclamacoes: "Livro de Reclamações (Libro de Reclamaciones)", area: "Área reservada (Socios)",
    direitos: "Todos los derechos reservados", licenca: "Con licencia de Turismo de Portugal",
  },
  FR: {
    frase: "Service premium de transferts à Lisbonne et dans sa région.",
    servicos: "Services",
    lista: ["Transferts aéroport", "Transferts hôtel", "Visites privées", "Transferts restaurant", "Service entreprises"],
    contacto: "Contact", legal: "Mentions légales",
    privacidade: "Politique de confidentialité", termos: "Conditions générales", espera: "Politique d'Attente",
    reclamacoes: "Livro de Reclamações (Livre des réclamations)", area: "Espace réservé (Partenaires)",
    direitos: "Tous droits réservés", licenca: "Agréé par Turismo de Portugal",
  },
  IT: {
    frase: "Servizio premium di transfer a Lisbona e dintorni.",
    servicos: "Servizi",
    lista: ["Transfer aeroporto", "Transfer hotel", "Tour privati", "Transfer ristorante", "Servizio aziendale"],
    contacto: "Contatti", legal: "Note legali",
    privacidade: "Informativa sulla privacy", termos: "Termini e condizioni", espera: "Politica di Attesa",
    reclamacoes: "Livro de Reclamações (Libro dei reclami)", area: "Area riservata (Partner)",
    direitos: "Tutti i diritti riservati", licenca: "Autorizzato da Turismo de Portugal",
  },
};

/* ─── ATC Flight Radar — all animations via CSS classes, zero JS ─── */
function RadarIllustration({ variant = "default", states }: { variant?: "default" | "hero"; states?: readonly [string, string, string] }) {
  const isHero = variant === "hero";
  /* Fixed plane positions — first 5 shown on mobile, all 8 on desktop */
  const allPlanes = [
    { cx: 80,  cy: 70,  code: "TP1923", sz: 14, moveCls: "radar-move-1", blipCls: "radar-blip-1", trail: true },
    { cx: 150, cy: 60,  code: "AF1025", sz: 12, moveCls: "radar-move-2", blipCls: "radar-blip-2", trail: true },
    { cx: 170, cy: 110, code: "BA502",  sz: 16, moveCls: "radar-move-3", blipCls: "radar-blip-3", trail: true },
    { cx: 60,  cy: 140, code: "LH1148", sz: 11, moveCls: "radar-move-4", blipCls: "radar-blip-4", trail: true },
    { cx: 130, cy: 160, code: "EK191",  sz: 13, moveCls: "radar-move-5", blipCls: "radar-blip-5", trail: false },
    { cx: 100, cy: 90,  code: "FR8832", sz: 12, moveCls: "",             blipCls: "radar-blip-6", trail: false, desktopOnly: true },
    { cx: 180, cy: 150, code: "QR345",  sz: 14, moveCls: "radar-move-7", blipCls: "radar-blip-7", trail: true, desktopOnly: true },
    { cx: 50,  cy: 100, code: "IB3102", sz: 11, moveCls: "",             blipCls: "radar-blip-8", trail: true, desktopOnly: true },
  ] as const;

  return (
    <div className={`relative aspect-square select-none mx-auto ${isHero ? "radar-hero w-[300px] md:w-[400px] lg:w-[500px]" : "w-[260px] md:w-[320px] lg:w-[420px]"}`}>
      {/* LIVE indicator */}
      <div className="absolute top-2 right-3 flex items-center gap-1.5 z-10">
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--hub-gold)] radar-live" />
        <span className="text-[var(--hub-gold)] text-[9px] tracking-[0.15em] uppercase font-mono">LIVE</span>
      </div>

      <svg viewBox="0 0 240 240" className="w-full h-full">
        <defs>
          <radialGradient id="sweepCone">
            <stop offset="0%" stopColor="var(--hub-gold)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--hub-gold)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="blipG">
            <stop offset="0%" stopColor="var(--hub-gold)" stopOpacity="0.7" />
            <stop offset="100%" stopColor="var(--hub-gold)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Concentric rings */}
        <circle cx="120" cy="120" r="100" fill="none" stroke="var(--hub-gold)" strokeWidth="0.5" opacity="0.35" />
        <circle cx="120" cy="120" r="75"  fill="none" stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.25" />
        <circle cx="120" cy="120" r="50"  fill="none" stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />
        <circle cx="120" cy="120" r="25"  fill="none" stroke="var(--hub-gold)" strokeWidth="0.3" opacity="0.15" />

        {/* Crosshair */}
        <line x1="20" y1="120" x2="220" y2="120" stroke="var(--hub-gold)" strokeWidth="0.3" opacity="0.12" />
        <line x1="120" y1="20" x2="120" y2="220" stroke="var(--hub-gold)" strokeWidth="0.3" opacity="0.12" />

        {/* Tick marks every 30° — pre-computed fixed positions */}
        <line x1="217" y1="120" x2="224" y2="120" stroke="var(--hub-gold)" strokeWidth="0.7" opacity="0.4" />
        <line x1="204" y1="71"  x2="207" y2="69"  stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />
        <line x1="169" y1="35"  x2="170" y2="32"  stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />
        <line x1="120" y1="23"  x2="120" y2="16"  stroke="var(--hub-gold)" strokeWidth="0.7" opacity="0.4" />
        <line x1="71"  y1="35"  x2="70"  y2="32"  stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />
        <line x1="36"  y1="71"  x2="33"  y2="69"  stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />
        <line x1="23"  y1="120" x2="16"  y2="120" stroke="var(--hub-gold)" strokeWidth="0.7" opacity="0.4" />
        <line x1="36"  y1="169" x2="33"  y2="171" stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />
        <line x1="71"  y1="205" x2="70"  y2="208" stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />
        <line x1="120" y1="217" x2="120" y2="224" stroke="var(--hub-gold)" strokeWidth="0.7" opacity="0.4" />
        <line x1="169" y1="205" x2="170" y2="208" stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />
        <line x1="204" y1="169" x2="207" y2="171" stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" />

        {/* Cardinal labels + coordinates */}
        <text x="120" y="14"  textAnchor="middle" fill="var(--hub-gold)" opacity="0.5" fontSize="5.5" className="font-mono">N</text>
        <text x="120" y="234" textAnchor="middle" fill="var(--hub-gold)" opacity="0.5" fontSize="5.5" className="font-mono">S</text>
        <text x="10"  y="122" textAnchor="middle" fill="var(--hub-gold)" opacity="0.5" fontSize="5.5" className="font-mono">W</text>
        <text x="232" y="122" textAnchor="middle" fill="var(--hub-gold)" opacity="0.5" fontSize="5.5" className="font-mono">E</text>
        <text x="22"  y="28"  fill="var(--hub-gold)" opacity="0.35" fontSize="4.5" className="font-mono">38.7°N</text>
        <text x="185" y="232" fill="var(--hub-gold)" opacity="0.35" fontSize="4.5" className="font-mono">9.1°W</text>

        {/* Center: LIS */}
        <circle cx="120" cy="120" r="3" fill="var(--hub-gold)" opacity="0.3" />
        <circle cx="120" cy="120" r="1.2" fill="var(--hub-gold)" opacity="0.7" />
        <text x="120" y="130" textAnchor="middle" fill="var(--hub-gold)" opacity="0.6" fontSize="5" fontWeight="bold" className="font-mono">LIS</text>

        {/* Rotating sweep arm + trail — CSS class only */}
        <g className="radar-sweep">
          <path d="M 120 120 L 220 120 A 100 100 0 0 0 203 68 Z" fill="url(#sweepCone)" />
          <line x1="120" y1="120" x2="220" y2="120" stroke="var(--hub-gold)" strokeWidth="1" opacity="0.6" />
        </g>

        {/* Flight blips — 5 on mobile, 8 on desktop */}
        {allPlanes.map((p, i) => (
          <g key={i} className={`${p.moveCls} ${"desktopOnly" in p && p.desktopOnly ? "hidden lg:block" : ""}`}>
            {p.trail && (
              <line x1={p.cx - 8} y1={p.cy - 8} x2={p.cx} y2={p.cy}
                stroke="var(--hub-gold)" strokeWidth="0.4" opacity="0.2" strokeDasharray="2 2" />
            )}
            <circle cx={p.cx} cy={p.cy} r={p.sz * 0.35 + 2} fill="url(#blipG)" className={p.blipCls} />
            <text x={p.cx} y={p.cy + p.sz * 0.15} textAnchor="middle"
              fill="var(--hub-gold)" opacity="0.9" fontSize={p.sz} className={p.blipCls}>
              ✈
            </text>
            <text x={p.cx + p.sz * 0.35 + 4} y={p.cy - 3}
              fill="var(--hub-gold)" opacity="0.4" fontSize="3.8" className="font-mono">
              {p.code}
            </text>
          </g>
        ))}
      </svg>

      {/* Data readout */}
      <div className="absolute -bottom-8 lg:-bottom-10 left-0 right-0 text-center space-y-0.5 lg:space-y-1">
        <p className="text-[var(--hub-gold)] text-[8px] lg:text-[10px] tracking-[0.2em] uppercase opacity-80 font-mono">
          MONITORING ACTIVE
        </p>
        <p className="text-[var(--hub-gold)] text-[7px] lg:text-[9px] tracking-[0.15em] uppercase opacity-60 font-mono">
          SYNC EVERY 30s
        </p>
        {isHero && states && (
          <div className="relative h-4 mt-1.5" aria-live="off">
            {states.map((s, i) => (
              <p key={i} className={`rstate rstate-${i + 1} absolute inset-x-0 text-[var(--hub-gold)] text-[8px] lg:text-[10px] tracking-[0.1em] uppercase font-mono`}>
                {s}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Inline keyframes — immune to Tailwind purging */}
      <style dangerouslySetInnerHTML={{ __html: `
        .radar-sweep{transform-origin:120px 120px;animation:_rspin 4s linear infinite}
        .radar-live{animation:_rpulse 2s ease-in-out infinite}
        .radar-blip-1{animation:_rblink 2s ease-in-out infinite}
        .radar-blip-2{animation:_rblink 2.4s ease-in-out infinite .5s}
        .radar-blip-3{animation:_rblink 1.8s ease-in-out infinite 1.2s}
        .radar-blip-4{animation:_rblink 2.6s ease-in-out infinite .8s}
        .radar-blip-5{animation:_rblink 2.2s ease-in-out infinite 1.8s}
        .radar-blip-6{animation:_rblink 3s ease-in-out infinite .3s}
        .radar-blip-7{animation:_rblink 2s ease-in-out infinite 2.5s}
        .radar-blip-8{animation:_rblink 2.8s ease-in-out infinite .9s}
        .radar-move-1{animation:_rmv1 20s linear infinite}
        .radar-move-2{animation:_rmv2 28s linear infinite}
        .radar-move-3{animation:_rmv3 18s linear infinite}
        .radar-move-4{animation:_rmv4 25s linear infinite}
        .radar-move-5{animation:_rmv5 22s linear infinite}
        .radar-move-7{animation:_rmv1 24s linear infinite}
        @keyframes _rspin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
        @keyframes _rpulse{0%,100%{opacity:1}50%{opacity:.3}}
        @keyframes _rblink{0%,100%{opacity:.3}50%{opacity:1}}
        @keyframes _rmv1{0%{transform:translate(0,0)}50%{transform:translate(-8px,6px)}100%{transform:translate(0,0)}}
        @keyframes _rmv2{0%{transform:translate(0,0)}50%{transform:translate(7px,8px)}100%{transform:translate(0,0)}}
        @keyframes _rmv3{0%{transform:translate(0,0)}50%{transform:translate(-6px,-10px)}100%{transform:translate(0,0)}}
        @keyframes _rmv4{0%{transform:translate(0,0)}50%{transform:translate(10px,-4px)}100%{transform:translate(0,0)}}
        @keyframes _rmv5{0%{transform:translate(0,0)}50%{transform:translate(-10px,5px)}100%{transform:translate(0,0)}}
        .rstate{opacity:0;animation:_rcycle 9s ease-in-out infinite}
        .rstate-1{animation-delay:0s}
        .rstate-2{animation-delay:3s}
        .rstate-3{animation-delay:6s}
        @keyframes _rcycle{0%{opacity:0}4%{opacity:1}29%{opacity:1}33%{opacity:0}100%{opacity:0}}
        @media(prefers-reduced-motion:reduce){
          .radar-hero .radar-sweep{animation:none}
          .radar-hero [class*="radar-blip"]{animation:none;opacity:.7}
          .radar-hero .radar-live{animation:none}
          .radar-hero .rstate{animation:none;opacity:0}
          .radar-hero .rstate-1{opacity:1}
        }
      `}} />
    </div>
  );
}
const WA_URL = `https://wa.me/${COMPANY.whatsapp.replace(/\+/g, "")}`;

/* ─── Números/condições em mono (dados de sistema): envolve "90", "3h", etc. ─── */
function MonoNums({ text }: { text: string }) {
  const parts = text.split(/(\d+h?)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^\d+h?$/.test(p)
          ? <span key={i} className="font-mono">{p}</span>
          : <span key={i}>{p}</span>
      )}
    </>
  );
}

/* ─── Fade-in on scroll ─── */
function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.8, delay, ease: [0.25, 0.1, 0.25, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* ─── Reviews reveal — IntersectionObserver + CSS (SSR-safe, respeita
   prefers-reduced-motion via media query em .rv). Uma única animação
   orquestrada, com stagger por transition-delay. ─── */
function ScrollReveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { rootMargin: "0px 0px -60px 0px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} className={`rv ${visible ? "rv-in" : ""} ${className}`} style={{ transitionDelay: `${delay}s` }}>
      {children}
    </div>
  );
}

/* ─── Google reviews — section helpers ─── */
function GoogleG({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path fill="#4285F4" d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z" />
      <path fill="#34A853" d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z" />
      <path fill="#FBBC05" d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24s.85 6.91 2.34 9.88l7.35-5.7z" />
      <path fill="#EA4335" d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z" />
    </svg>
  );
}

function Stars({ label, className = "" }: { label: string; className?: string }) {
  return (
    <span role="img" aria-label={label} className={`inline-flex gap-0.5 ${className}`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} viewBox="0 0 20 20" className="w-4 h-4 fill-[var(--hub-gold)]" aria-hidden="true">
          <path d="M10 1.5l2.47 5.01 5.53.8-4 3.9.94 5.5L10 14.6l-4.95 2.6.94-5.5-4-3.9 5.53-.8L10 1.5z" />
        </svg>
      ))}
    </span>
  );
}

function ReviewAvatar({ initials, size = "md" }: { initials: string; size?: "md" | "lg" }) {
  const dim = size === "lg" ? "w-12 h-12 text-base" : "w-10 h-10 text-sm";
  return (
    <div className={`${dim} rounded-full border border-[var(--hub-gold)]/60 flex items-center justify-center text-[var(--hub-gold)] font-semibold shrink-0`} aria-hidden="true">
      {initials}
    </div>
  );
}

function ReviewCard({ review, t, lang, featured = false }: { review: ReviewItem; t: ReturnType<typeof getLandingT>; lang: LandingLang; featured?: boolean }) {
  const siteLang = siteLangToReviewLang(lang);
  const objLabel = review.objKey ? (t[review.objKey] as string) : review.objFixed ?? "";
  const translation = siteLang !== review.lang ? review.translations[siteLang] : undefined;
  const writtenInAria = `${t.reviewWrittenIn} ${LANG_NAMES[lang][review.lang]}`;

  return (
    <article className={`flex flex-col rounded-2xl border border-[var(--hub-line)] bg-[var(--hub-graphite)] ${featured ? "p-7 md:p-9" : "p-6"}`}>
      {/* Objection eyebrow */}
      <p className="text-[var(--hub-gold)] text-[10px] md:text-xs tracking-[0.2em] uppercase font-semibold font-body mb-4">{objLabel}</p>

      {/* Original text — the star of the card */}
      <div className="relative">
        {featured && (
          <span aria-hidden="true" className="absolute -top-8 -left-1 text-[var(--hub-gold)]/20 leading-none select-none" style={{ fontFamily: "var(--font-display)", fontSize: "5.5rem" }}>&ldquo;</span>
        )}
        <p className={`relative text-[var(--hub-white)] ${featured ? "text-lg md:text-xl leading-relaxed" : "text-sm md:text-base leading-relaxed"}`}>
          {review.text}
        </p>
      </div>

      {/* Conditional translation block — original is the star, translation is a courtesy */}
      {translation && (
        <div className="mt-4 pt-3 border-t border-[#242424]">
          <p className="text-[#8A8A8A] text-[10px] tracking-wider uppercase mb-1">{t.reviewTranslationLabel}</p>
          <p className="text-[var(--hub-muted)] text-xs md:text-sm italic leading-relaxed">{translation}</p>
        </div>
      )}

      {/* Footer */}
      <div className="mt-auto pt-5 flex items-center gap-3">
        <ReviewAvatar initials={review.initials} size={featured ? "lg" : "md"} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-white text-sm font-medium truncate">{review.name}</p>
            <img src={`/flags/${review.lang}.jpg`} alt="" role="img" aria-label={writtenInAria} className="w-5 h-3.5 rounded-sm object-cover shrink-0" />
          </div>
          <div className="flex items-center gap-2 mt-1">
            <Stars label={t.reviewStarsAria} />
            <span className="text-[#8A8A8A] text-xs">via Google</span>
          </div>
        </div>
      </div>
    </article>
  );
}

/* ================================================================== */

/* A política de espera na língua escolhida (05/11/2026). */
const POLITICA_ESPERA: Record<LandingLang, string> = {
  PT: "/politica-de-espera",
  EN: "/waiting-policy",
  ES: "/es/politica-de-espera",
  FR: "/fr/politique-d-attente",
  IT: "/it/politica-di-attesa",
};

export default function LandingPage() {
  const [lang, setLangState] = useState<LandingLang>("EN");
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const setLang = (l: LandingLang) => {
    setLangState(l);
    try { localStorage.setItem(LANG_KEY, l.toLowerCase()); } catch { /* sem armazenamento: fica só nesta visita */ }
  };
  /* Lido só depois de a página abrir, para não dar erro de hidratação. */
  useEffect(() => {
    let escolhida = langValida(new URLSearchParams(window.location.search).get("lang"));
    if (!escolhida) {
      try { escolhida = langValida(localStorage.getItem(LANG_KEY)); } catch { /* sem armazenamento */ }
    }
    if (escolhida) setLangState(escolhida);
    /* ?reservar=1 (a /reserva sem pedido, ou o link ?w= do WhatsApp) e ?reservar=regresso abrem a gaveta.
       O endereço fica limpo logo a seguir (nada de códigos no histórico). */
    const q = new URLSearchParams(window.location.search);
    const w = q.get("w") || "";
    if (COD_RE.test(w)) setBEntrada(w);
    /* 08/12: o link do preço da Roberta pode trazer o destino (&d=) e as pessoas (&n=) ditos no chat: pré-preenchidos */
    const pf = prefillChat(q.get("d") || "", q.get("n") || "");
    if (pf.n >= 7) { setBPax(7); setBPaxN(pf.n); } else if (pf.n >= 1) setBPax(pf.n);
    if (pf.d) prefillDestRef.current = DESTINOS_CHAT[pf.d];
    const rv = q.get("reservar");
    if (rv === "regresso") {
      const r = lerRegresso();
      guardarRegresso(null);
      if (r) {
        setBOrigin(r.origemTexto);
        setBDest(r.destinoTexto);
        setBOrigemLugar(r.origem);
        setBDestinoLugar(r.destino);
        setBOrigemAero(r.origemAeroporto);
        setBDestinoAero(r.destinoAeroporto);
        setBNome(r.nome);
        setBPhone(r.telefone);
        if (COD_RE.test(r.entrada)) setBEntrada(r.entrada);
        if (r.pessoas >= 7) { setBPax(7); setBPaxN(r.pessoas); } else if (r.pessoas >= 1) setBPax(r.pessoas);
        if (r.malasGrandes >= 7) { setBBags(7); setBBagsN(r.malasGrandes); } else if (r.malasGrandes >= 0) setBBags(r.malasGrandes);
      }
    }
    if (rv) {
      setDrawerOpen(true);
      const lg = q.get("lang");
      window.history.replaceState(null, "", window.location.pathname + (lg ? `?lang=${encodeURIComponent(lg)}` : ""));
    }
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const t = getLandingT(lang);

  /* ── Scroll lock when drawer open ── */
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  /* ── Booking state ── */
  const [bOrigin, setBOrigin] = useState("");
  const [bDest, setBDest] = useState("");
  const [bDate, setBDate] = useState("");
  // Hora de recolha — dois seletores (00–23 / minutos de 5 em 5) em vez do
  // campo nativo, que mostra AM/PM num browser em inglês. Opcional: sem hora
  // escolhida, a mensagem não leva a hora.
  const [bHour, setBHour] = useState("");
  const [bMin, setBMin] = useState("00");
  const [bPax, setBPax] = useState(2);
  const [bBags, setBBags] = useState(2);   // malas grandes (de porão); 7 = "7+"
  const [bPhone, setBPhone] = useState("");
  /* Reserva pela página (Frente A): a gaveta é o único formulário. Cada morada guarda o lugar do Google (placeId, coordenadas,
     concelho) e se é um aeroporto — é isso que decide o sentido (chegada/partida/entre moradas) e se pede o voo. */
  const [bNome, setBNome] = useState("");
  const [bVoo, setBVoo] = useState("");
  const [bPaxN, setBPaxN] = useState(7); // o número exato quando escolhem «7+»
  const [bBagsN, setBBagsN] = useState(7);
  const [bOrigemLugar, setBOrigemLugar] = useState<Lugar | null>(null);
  const [bDestinoLugar, setBDestinoLugar] = useState<Lugar | null>(null);
  const [bOrigemAero, setBOrigemAero] = useState(false);
  const [bDestinoAero, setBDestinoAero] = useState(false);
  const [bEntrada, setBEntrada] = useState(""); // o código do ?w= (o WhatsApp já identifica o telefone)
  const prefillDestRef = useRef<{ v: string; q: string } | null>(null); // 08/12: o destino do chat, escolhido quando a Google estiver pronta
  const [bErros, setBErros] = useState<ErroCampo[]>([]);
  const [bGoogleFalhou, setBGoogleFalhou] = useState<"" | "origem" | "destino">("");
  const [bEnviar, setBEnviar] = useState(false);
  const [bAviso, setBAviso] = useState("");
  const tg = TEXTOS_GAVETA[lang];
  // Chip «✈ Aeroporto de Lisboa» acende por IDENTIFICAÇÃO do sítio (chip ou
  // escolha na lista que seja o aeroporto de Lisboa), nunca por o texto
  // conter «Aeroporto» — «Aeroporto do Porto» acendia-o por engano.
  const [bOriginIsLIS, setBOriginIsLIS] = useState(false);
  // km: inteiro a partir dos METROS (independente da língua do browser);
  // duração: texto da Google, como antes.
  const [routeInfo, setRouteInfo] = useState<{ km: number; duration: string } | null>(null);
  const routeReqRef = useRef(0);

  const calcRoute = useCallback(() => {
    if (!bOrigin || !bDest) return;
    const req = ++routeReqRef.current;
    try {
      const gm = (window as unknown as Record<string, unknown>).google as { maps: { DistanceMatrixService: new () => { getDistanceMatrix: (o: unknown, cb: (r: unknown, s: string) => void) => void }; DistanceMatrixStatus: { OK: string }; TravelMode: { DRIVING: string } } } | undefined;
      if (!gm?.maps) return;
      new gm.maps.DistanceMatrixService().getDistanceMatrix(
        { origins: [bOrigin], destinations: [bDest], travelMode: gm.maps.TravelMode.DRIVING },
        (r: unknown, s: string) => {
          if (req !== routeReqRef.current) return; // resposta de um par antigo
          if (s !== gm.maps.DistanceMatrixStatus.OK) return;
          const el = (r as { rows: { elements: { distance?: { value: number }; duration?: { text: string }; status: string }[] }[] }).rows[0]?.elements[0];
          if (el?.status !== "OK") return;
          const km = Math.round((el.distance?.value ?? 0) / 1000);
          // Nunca «0 km»: sem distância útil, a linha simplesmente não aparece
          if (km >= 1) setRouteInfo({ km, duration: el.duration?.text ?? "" });
        },
      );
    } catch { /* silent — o orçamento sai na mesma sem os km */ }
  }, [bOrigin, bDest]);

  // Qualquer mudança de origem/destino apaga logo os km anteriores: se o novo
  // cálculo falhar, não fica a distância do par antigo na gaveta nem na mensagem.
  useEffect(() => {
    setRouteInfo(null);
    if (!bOrigin || !bDest) { routeReqRef.current++; return; }
    const t = setTimeout(calcRoute, 600);
    return () => clearTimeout(t);
  }, [bOrigin, bDest, calcRoute]);

  /* ── Google Places — autocomplete da gaveta ──
     Portugal inteiro continua escolhível (Porto, Algarve: há transferes
     longos); a pesquisa só é ENVIESADA para a região de Lisboa (~50 km do
     centro). Instâncias limpas ao fechar a gaveta: antes cada abertura
     deixava mais dois autocompletes e as respectivas listas no <body>. */
  useEffect(() => {
    if (!drawerOpen) return;
    type Place = SitioGoogle;
    type AC = { addListener: (e: string, cb: () => void) => void; getPlace: () => Place };
    type GM = { maps: { places?: { Autocomplete: new (el: HTMLInputElement, o: Record<string, unknown>) => AC }; event: { clearInstanceListeners: (i: unknown) => void } } };
    const LISBOA_BIAS = { north: 39.17, south: 38.27, east: -8.56, west: -9.72 }; // ±50 km de Lisboa
    const LIS = { lat: 38.7742, lng: -9.1342 }; // Aeroporto Humberto Delgado
    const isLisbonAirport = (p: Place): boolean => {
      const loc = p.geometry?.location;
      if (!loc || !p.types?.includes("airport")) return false;
      const dLat = (loc.lat() - LIS.lat) * 111;
      const dLng = (loc.lng() - LIS.lng) * 86.7;
      return Math.hypot(dLat, dLng) < 3; // < 3 km do terminal
    };
    const opts = {
      types: ["establishment", "geocode"],
      componentRestrictions: { country: "pt" },
      bounds: LISBOA_BIAS,
      strictBounds: false,
      fields: CAMPOS_GOOGLE,
    };
    const instances: AC[] = [];
    let gmRef: GM | undefined;
    const init = (): boolean => {
      const gm = (window as unknown as Record<string, unknown>).google as GM | undefined;
      const oEl = document.getElementById("drawerOrigin") as HTMLInputElement | null;
      const dEl = document.getElementById("drawerDest") as HTMLInputElement | null;
      if (!gm?.maps?.places || !oEl || !dEl) return false;
      gmRef = gm;
      const oAc = new gm.maps.places.Autocomplete(oEl, opts);
      oAc.addListener("place_changed", () => {
        const pl = oAc.getPlace();
        const e = escolhaDoSitio(pl, oEl.value);
        setBOrigin(oEl.value); setBOriginIsLIS(isLisbonAirport(pl));
        setBOrigemLugar(e?.lugar ?? null); setBOrigemAero(!!e?.aeroporto); setBGoogleFalhou(e ? "" : "origem");
      });
      const dAc = new gm.maps.places.Autocomplete(dEl, opts);
      dAc.addListener("place_changed", () => {
        const e = escolhaDoSitio(dAc.getPlace(), dEl.value);
        setBDest(dEl.value);
        setBDestinoLugar(e?.lugar ?? null); setBDestinoAero(!!e?.aeroporto); setBGoogleFalhou(e ? "" : "destino");
      });
      instances.push(oAc, dAc);
      const pfd = prefillDestRef.current; // 08/12: o destino que veio do chat — como se tocasse numa pastilha
      if (pfd) { prefillDestRef.current = null; void pastilha("destino", pfd.v, pfd.q); }
      return true;
    };
    const iv = setInterval(() => { if (init()) clearInterval(iv); }, 500);
    return () => {
      clearInterval(iv);
      instances.forEach((i) => gmRef?.maps.event.clearInstanceListeners(i));
      // Na landing só a gaveta usa autocomplete — as listas no <body> são dela
      document.querySelectorAll(".pac-container").forEach((el) => el.remove());
    };
  }, [drawerOpen]);

  /* As pastilhas procuram o sítio no Google (o servidor só aceita lugares com placeId). */
  const pastilha = async (lado: "origem" | "destino", texto: string, consulta: string) => {
    if (lado === "origem") { setBOrigin(texto); setBOrigemLugar(null); setBOrigemAero(ehAeroporto(texto)); } else { setBDest(texto); setBDestinoLugar(null); setBDestinoAero(ehAeroporto(texto)); }
    const e = await procurarSitio(consulta, texto);
    if (lado === "origem") { setBOrigemLugar(e?.lugar ?? null); setBOrigemAero(!!e?.aeroporto || ehAeroporto(texto)); }
    else { setBDestinoLugar(e?.lugar ?? null); setBDestinoAero(!!e?.aeroporto || ehAeroporto(texto)); }
    setBGoogleFalhou(e ? "" : lado);
  };

  /** O texto do erro de um campo da gaveta (sem detalhe técnico). */
  const erroG = (c: Campo): string | undefined => {
    const e = bErros.find((x) => x.campo === c);
    if (!e) return c === bGoogleFalhou ? tg.eGoogle : undefined;
    if (c === "nome") return tg.eNome;
    if (c === "telefone") return tg.eTelefone;
    if (c === "origem" || c === "destino") return c === bGoogleFalhou ? tg.eGoogle : (c === "origem" ? bOrigin : bDest).trim() ? tg.eMorada : tg.eVazio;
    if (c === "voo") return e.motivo === "falta" ? tg.eVazio : tg.eVoo;
    if (c === "data") return e.motivo === "passado" ? tg.eDataPassado : e.motivo === "longe" ? tg.eDataLonge : tg.eVazio;
    return tg.eVazio;
  };
  const ErroG = ({ c }: { c: Campo }) => {
    const x = erroG(c);
    return x ? <p role="alert" className="text-[var(--hub-erro)] text-[11px] mt-1">{x}</p> : null;
  };

  /* «Pedir o meu valor»: o reservaAPedido (pelo servidor do site) e a /reserva. O token fica em sessionStorage. */
  const enviarPedido = async () => {
    if (bEnviar) return;
    setBAviso("");
    const pedido: PedidoReserva = {
      sentido: sentidoDe(bOrigemAero, bDestinoAero),
      voo: bVoo.trim(),
      data: bDate,
      hora: bHour ? `${bHour}:${bMin}` : "",
      origem: bOrigemLugar as Lugar,
      destino: bDestinoLugar as Lugar,
      pessoas: bPax >= 7 ? bPaxN : bPax,
      malasGrandes: bBags >= 7 ? bBagsN : bBags,
      nome: bNome.trim(),
      lingua: lang,
      entrada: bEntrada,
      telefone: bEntrada ? "" : bPhone.trim(),
    };
    const locais = validarPedido(pedido);
    setBErros(locais);
    if (locais.length) return;
    setBEnviar(true);
    let r: Resposta = { ok: false, estado: "ocupado" };
    for (let k = 0; k < 3; k++) {
      r = await pedirValor(pedido);
      if (r.estado !== "ocupado") break;
      await new Promise((ok) => setTimeout(ok, 3000));
    }
    if (r.ok && r.token) {
      guardarPedido({ token: r.token, id: r.id || "", nome: pedido.nome.split(" ")[0], lingua: lang, via: r.via, criadoEm: Date.now(), pedido });
      window.location.assign("/reserva");
      return;
    }
    setBEnviar(false);
    if (r.estado === "dados" && r.erros?.length) setBErros(r.erros);
    else setBAviso(tg.eGeral);
  };

  const scrollTo = (id: string) => { setMenuOpen(false); setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }), 150); };

  /* ── Nav scroll background ── */
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 40);
    window.addEventListener("scroll", h, { passive: true }); h();
    return () => window.removeEventListener("scroll", h);
  }, []);

  /* ── Sticky mobile CTA: só aparece quando o CTA do hero sai do viewport ──
     SSR-safe: estado inicial escondido, ativação só no cliente (padrão ScrollReveal). */
  const reduceMotion = useReducedMotion();
  const heroCtaRef = useRef<HTMLButtonElement>(null);
  const [showStickyCta, setShowStickyCta] = useState(false);
  useEffect(() => {
    const el = heroCtaRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => setShowStickyCta(!entry.isIntersecting),
      { threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  /* ================================================================ */

  return (
    <>
      <Script src="https://maps.googleapis.com/maps/api/js?key=AIzaSyBe4UwnVYRP5KAUOtHg3diD6kPTif3VN30&libraries=places" strategy="lazyOnload" />

      <div lang={lang.toLowerCase()} className="bg-background text-foreground min-h-screen overflow-x-hidden transition-colors duration-300">

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  NAVBAR                                                     */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${scrolled ? "bg-background/90 backdrop-blur-md" : "bg-transparent"}`}>
          <div className="max-w-7xl mx-auto px-6 lg:px-12 h-16 flex items-center justify-between">
            <a href="#" className="flex-shrink-0">
              <Image src="/images/logo.png" alt="HUB Transfer" width={140} height={40} className="h-10 w-auto" priority />
            </a>

            {/* Desktop links */}
            <div className="hidden md:flex items-center gap-8">
              {[
                { label: t.navHow, id: "how" },
                { label: t.navWhy, id: "why" },
                { label: t.navGuarantee, id: "guarantee" },
              ].map((l) => (
                <button key={l.id} onClick={() => scrollTo(l.id)} className="text-[13px] text-[#D0D0D0] hover:text-white transition-colors tracking-wide uppercase cursor-pointer">
                  {l.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 md:gap-4">
              <div className="hidden md:flex items-center gap-4">
                {/* Lang — as cinco, com 44×44 de área de toque (ecrãs largos) */}
                <div className="hidden lg:flex gap-1">
                  {LANGS.map((l) => (
                  <button key={l} type="button" onClick={() => setLang(l)} aria-label={l} aria-pressed={lang === l}
                    className="w-11 h-11 flex items-center justify-center cursor-pointer group">
                    <span className={`w-8 h-6 rounded overflow-hidden border transition-all ${lang === l ? "border-[var(--hub-gold)]/60 opacity-100" : "border-transparent opacity-40 group-hover:opacity-70"}`}>
                      <img src={`/flags/${l.toLowerCase()}.jpg`} alt={l} className="w-full h-full object-cover" />
                    </span>
                  </button>
                  ))}
                </div>
                <button onClick={() => setDrawerOpen(true)}
                  className="text-[13px] font-semibold tracking-wider uppercase px-5 py-2 border border-[var(--hub-gold)]/30 text-[var(--hub-gold)] hover:bg-[var(--hub-gold)] hover:text-black transition-all duration-300 cursor-pointer">
                  {t.navBook}
                </button>
              </div>

              {/* Lang — a bandeira da língua que se vê; ao tocar, as cinco (telemóvel e ecrãs médios) */}
              <div className="relative lg:hidden">
                <button type="button" onClick={() => setLangMenuOpen((o) => !o)} aria-label={lang} aria-haspopup="true" aria-expanded={langMenuOpen}
                  className="w-11 h-11 flex items-center justify-center cursor-pointer">
                  <span className="w-8 h-6 rounded overflow-hidden border border-[var(--hub-gold)]/60">
                    <img src={`/flags/${lang.toLowerCase()}.jpg`} alt={lang} className="w-full h-full object-cover" />
                  </span>
                </button>
                {langMenuOpen && (
                  <div className="absolute right-0 top-full mt-1 flex flex-col gap-1 p-1 rounded-md bg-background/95 backdrop-blur-md border border-foreground/10 shadow-lg">
                    {LANGS.map((l) => (
                    <button key={l} type="button" onClick={() => { setLang(l); setLangMenuOpen(false); }} aria-label={l} aria-pressed={lang === l}
                    className="w-11 h-11 flex items-center justify-center cursor-pointer group">
                    <span className={`w-8 h-6 rounded overflow-hidden border transition-all ${lang === l ? "border-[var(--hub-gold)]/60 opacity-100" : "border-transparent opacity-40 group-hover:opacity-70"}`}>
                      <img src={`/flags/${l.toLowerCase()}.jpg`} alt={l} className="w-full h-full object-cover" />
                    </span>
                  </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Mobile hamburger */}
              <button className="md:hidden w-11 h-11 flex items-center justify-center text-[#D0D0D0] cursor-pointer" aria-label="Menu" onClick={() => { setLangMenuOpen(false); setMenuOpen(!menuOpen); }}>
                {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile menu */}
          <AnimatePresence>
            {menuOpen && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="md:hidden bg-background/95 backdrop-blur-md border-t border-foreground/5 overflow-hidden">
                <div className="px-6 py-6 space-y-4">
                  {[{ label: t.navHow, id: "how" }, { label: t.navWhy, id: "why" }, { label: t.navGuarantee, id: "guarantee" }].map((l) => (
                    <button key={l.id} onClick={() => scrollTo(l.id)} className="block text-[#D0D0D0] text-sm tracking-wide uppercase cursor-pointer">{l.label}</button>
                  ))}
                  <button onClick={() => { setMenuOpen(false); setDrawerOpen(true); }}
                    className="w-full text-center text-[13px] font-semibold tracking-wider uppercase py-3 border border-[var(--hub-gold)]/30 text-[var(--hub-gold)] hover:bg-[var(--hub-gold)] hover:text-[var(--hub-black)] transition-all cursor-pointer">
                    {t.navBook}
                  </button>
                  <div className="flex gap-1 pt-2">
                    {LANGS.map((l) => (
                  <button key={l} type="button" onClick={() => { setLang(l); setMenuOpen(false); }} aria-label={l} aria-pressed={lang === l}
                    className="w-11 h-11 flex items-center justify-center cursor-pointer group">
                    <span className={`w-8 h-6 rounded overflow-hidden border transition-all ${lang === l ? "border-[var(--hub-gold)]/60 opacity-100" : "border-transparent opacity-40 group-hover:opacity-70"}`}>
                      <img src={`/flags/${l.toLowerCase()}.jpg`} alt={l} className="w-full h-full object-cover" />
                    </span>
                  </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </nav>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  HERO                                                       */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section className="relative min-h-screen flex items-start lg:items-center" style={{ background: "radial-gradient(ellipse 85% 65% at 50% 42%, var(--hub-graphite) 0%, var(--hub-black) 68%)" }}>
          <div className="relative z-10 w-full max-w-6xl mx-auto px-6 pt-24 pb-16 lg:py-0 grid lg:grid-cols-2 gap-8 lg:gap-10 items-center">
            {/* Left — text (control-room readout) */}
            <div className="text-center lg:text-left">
              <p className="text-[var(--hub-gold)] text-[9px] md:text-xs tracking-[0.14em] md:tracking-[0.28em] whitespace-nowrap md:whitespace-normal uppercase font-mono mb-5">{t.heroEyebrow}</p>
              <h1 className="font-bold text-white" style={{ fontFamily: "var(--font-display)", fontSize: "clamp(2.6rem, 7vw, 7rem)", lineHeight: 1.02, letterSpacing: "-0.02em" }}>
                {t.headline}
                <span className="block" style={{ color: "var(--hub-gold)" }}>{t.headlineHighlight}</span>
              </h1>
              <p className="mt-6 text-white/85 text-base md:text-lg leading-relaxed max-w-xl mx-auto lg:mx-0">{t.subheadline}</p>
              <div className="mt-8">
                <button ref={heroCtaRef} onClick={() => setDrawerOpen(true)}
                  className="inline-flex items-center gap-2 bg-[var(--hub-gold)] text-black text-[13px] font-semibold tracking-[0.15em] uppercase px-8 py-4 hover:bg-[var(--hub-gold)]/90 transition-colors duration-300 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--hub-gold)]">
                  {t.ctaBook}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <p className="mt-4 text-[var(--hub-dim)] text-xs tracking-wide">{t.ctaSupport}</p>
              </div>
            </div>
            {/* Right — radar (the single hero animation) */}
            <div className="flex justify-center lg:justify-end mt-6 lg:mt-0" aria-hidden="true">
              <RadarIllustration variant="hero" states={[t.heroRadarState1, t.heroRadarState2, t.heroRadarState3]} />
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  SOCIAL PROOF — Human + impactful                          */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section id="stats" className="bg-[#1A1A1A] border-y border-[var(--hub-line)]">
          <div className="max-w-4xl mx-auto px-6 py-4 text-center">
            <p className="text-[#B0B0B0] text-xs md:text-sm tracking-wide font-body">{t.factsBar}</p>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  PAIN — Centered text, solid dark background                */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section className="py-20 md:py-24 px-6" style={{ background: "linear-gradient(180deg, var(--hub-black) 0%, var(--hub-graphite) 100%)" }}>
          <div className="max-w-[700px] mx-auto text-center">
            <Reveal>
              <p className="text-[var(--hub-gold)] text-xs tracking-[0.25em] uppercase font-semibold font-body mb-4">{t.labelProblem}</p>
              <h2 className="text-2xl md:text-4xl font-bold leading-tight mb-6" style={{ fontFamily: "var(--font-display)" }}>
                {t.painTitle}
              </h2>
              <p className="text-[#D0D0D0] text-base leading-relaxed mb-6 max-w-[600px] mx-auto">{t.painDesc}</p>
              <p className="text-[var(--hub-gold)] text-sm font-semibold">{t.painSubtext}</p>
            </Reveal>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  TECHNOLOGY — Radar + sync description (THE SOLUTION)      */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section id="how" className="py-16 md:py-24 px-6">
          <div className="max-w-6xl mx-auto">
            <div className="flex flex-col lg:grid lg:grid-cols-[1fr_auto] gap-8 lg:gap-6 items-center">
              <Reveal delay={0.1} className="lg:order-2 mb-4 lg:mb-0">
                <RadarIllustration />
              </Reveal>
              <Reveal className="lg:order-1">
                <p className="text-[var(--hub-gold)] text-xs tracking-[0.25em] uppercase font-semibold font-body mb-4">{t.labelTech}</p>
                <h2 className="text-3xl md:text-5xl font-bold leading-tight mb-6" style={{ fontFamily: "var(--font-display)" }}>
                  {t.techTitle}
                </h2>
                <p className="text-[#D0D0D0] text-base leading-relaxed mb-8 max-w-lg">{t.algoDesc}</p>
                <div className="space-y-4">
                  {[
                    { icon: <Radio className="w-7 h-7" strokeWidth={1.5} />, text: t.algoFeature1 },
                    { icon: <BellRing className="w-7 h-7" strokeWidth={1.5} />, text: t.algoFeature2 },
                    { icon: <MessageSquareOff className="w-7 h-7" strokeWidth={1.5} />, text: t.algoFeature3 },
                  ].map((f, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.5, delay: i * 0.15, ease: "easeOut" }}
                      className="flex items-center gap-3 group"
                    >
                      <div className="text-[var(--hub-gold)] group-hover:scale-110 transition-transform duration-200 flex-shrink-0">{f.icon}</div>
                      <span className="text-[#F5F5F5] text-base font-semibold">{f.text}</span>
                    </motion.div>
                  ))}
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  WHY US — Image left, text right                            */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section id="why" className="py-16 md:py-24 px-6">
          <div className="max-w-6xl mx-auto">
            {/* Intro */}
            <Reveal>
              <p className="text-[var(--hub-gold)] text-xs tracking-[0.28em] uppercase font-semibold font-mono mb-4">{t.fleetEyebrow}</p>
              <h2 className="text-3xl md:text-5xl font-bold leading-tight mb-6 max-w-3xl" style={{ fontFamily: "var(--font-display)" }}>{t.fleetTitle}</h2>
              <p className="text-[#D0D0D0] text-base md:text-lg leading-relaxed mb-8 max-w-2xl">{t.fleetDesc}</p>
            </Reveal>

            {/* 3 features — slim inline row */}
            <Reveal delay={0.05}>
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-4 sm:gap-x-8 sm:gap-y-3 mb-12">
                {[
                  { icon: <Crosshair className="w-5 h-5" strokeWidth={1.5} />, text: t.fleetFeature1 },
                  { icon: <Radar className="w-5 h-5" strokeWidth={1.5} />, text: t.fleetFeature2 },
                  { icon: <Headphones className="w-5 h-5" strokeWidth={1.5} />, text: t.fleetFeature3 },
                ].map((f, i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    <span className="text-[var(--hub-gold)] flex-shrink-0">{f.icon}</span>
                    <span className="text-[#F5F5F5] text-sm font-semibold">{f.text}</span>
                  </div>
                ))}
              </div>
            </Reveal>

            {/* 3 category cards — altura natural (items-start).
                TODO(Tesla): o 3.º cartão (Sedan Executivo) tem um slot reservado para a
                foto REAL do Tesla da operação. Quando existir, inserir um <picture>
                WebP+fallback (disciplina da Fase 1), área ~16:9 no topo do cartão.
                NÃO usar stock. Até lá, o cartão vive só com ícone + texto. */}
            <div className="grid sm:grid-cols-3 gap-5 items-start">
              {[
                { icon: <Users className="w-6 h-6" strokeWidth={1.5} />, title: t.cat1Title, line: t.cat1Line, cap: t.cat1Cap },
                { icon: <Car className="w-6 h-6" strokeWidth={1.5} />, title: t.cat2Title, line: t.cat2Line, cap: t.cat2Cap },
                { icon: <Zap className="w-6 h-6" strokeWidth={1.5} />, title: t.cat3Title, line: t.cat3Line, cap: t.cat3Cap },
              ].map((cat, i) => (
                <ScrollReveal key={i} delay={i * 0.08}>
                  <article className="flex flex-col rounded-2xl border border-[var(--hub-line)] bg-[var(--hub-graphite)] p-6">
                    <p className="text-[var(--hub-dim)] text-[10px] tracking-[0.22em] uppercase font-mono mb-4">{t.catLabel}</p>
                    <span className="text-[var(--hub-gold)] mb-4">{cat.icon}</span>
                    <h3 className="text-white text-xl font-bold mb-2" style={{ fontFamily: "var(--font-display)" }}>{cat.title}</h3>
                    <p className="text-[#B0B0B0] text-sm leading-relaxed mb-4">{cat.line}</p>
                    <p className="text-[var(--hub-gold)] text-xs font-mono tracking-wide">{cat.cap}</p>
                  </article>
                </ScrollReveal>
              ))}
            </div>

            {/* Tours service band — full-width, fina */}
            <Reveal delay={0.1}>
              <div className="mt-6 rounded-2xl border border-[var(--hub-line)] bg-[var(--hub-graphite)]/60 px-6 py-5 flex items-start gap-4">
                <span className="text-[var(--hub-gold)] flex-shrink-0 mt-0.5"><Map className="w-6 h-6" strokeWidth={1.5} /></span>
                <p className="text-[#D0D0D0] text-sm md:text-base leading-relaxed">{t.toursLine}</p>
              </div>
            </Reveal>

            {/* Footnote */}
            <Reveal delay={0.12}>
              <p className="mt-6 text-[var(--hub-dim)] text-[10px] md:text-xs tracking-wide font-mono">{t.fleetFootnote}</p>
            </Reveal>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  HOW IT WORKS — 3 steps + image                            */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section className="py-16 md:py-24 px-6">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 lg:gap-0 items-center">
            <Reveal className="lg:pr-20">
              <p className="text-[var(--hub-gold)] text-xs tracking-[0.25em] uppercase font-semibold font-body mb-4">{t.labelHow}</p>
              <h2 className="text-3xl md:text-4xl font-bold leading-tight mb-10" style={{ fontFamily: "var(--font-display)" }}>
                {t.algoTitle}
              </h2>
              <div className="space-y-10">
                {[
                  { step: "01", title: t.step1Title, desc: t.step1Desc },
                  { step: "02", title: t.step2Title, desc: t.step2Desc },
                  { step: "03", title: t.step3Title, desc: t.step3Desc },
                ].map((s, i) => (
                  <div key={i} className="flex gap-5">
                    <div className="text-[var(--hub-gold)]/40 text-5xl font-bold leading-none flex-shrink-0 w-14" style={{ fontFamily: "var(--font-mono)" }}>{s.step}</div>
                    <div>
                      <h3 className="text-base font-semibold text-white mb-1.5">{s.title}</h3>
                      <p className="text-[#D0D0D0] text-sm leading-relaxed">{s.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
            <Reveal delay={0.2}>
              <div className="relative">
                <picture className="contents">
                  <source srcSet="/images/app.webp" type="image/webp" />
                  <img src="/images/app.jpg" alt="Aplicação HUB Transfer com vista de Lisboa" className="w-full h-[400px] lg:h-[520px] object-cover rounded-xl" />
                </picture>
                <div className="absolute inset-0 rounded-xl bg-gradient-to-r from-[var(--hub-black)]/50 to-transparent" />
              </div>
            </Reveal>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  PARTNERS — Scrolling logos                                */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section className="py-10 md:py-14 border-y border-[var(--hub-line)] overflow-hidden">
          <div className="max-w-6xl mx-auto px-4 md:px-6 text-center mb-8">
            <Reveal>
              <p className="text-[var(--hub-gold)] text-sm md:text-base font-semibold font-body">{t.partnersLabel}</p>
            </Reveal>
          </div>
          <div
            className="relative"
            onTouchStart={(e) => { const t = e.currentTarget.querySelector("[data-carousel]") as HTMLElement; if (t) t.style.animationPlayState = "paused"; }}
            onTouchEnd={(e) => { const t = e.currentTarget.querySelector("[data-carousel]") as HTMLElement; if (t) t.style.animationPlayState = "running"; }}
            onMouseDown={(e) => { const t = e.currentTarget.querySelector("[data-carousel]") as HTMLElement; if (t) t.style.animationPlayState = "paused"; }}
            onMouseUp={(e) => { const t = e.currentTarget.querySelector("[data-carousel]") as HTMLElement; if (t) t.style.animationPlayState = "running"; }}
            onMouseLeave={(e) => { const t = e.currentTarget.querySelector("[data-carousel]") as HTMLElement; if (t) t.style.animationPlayState = "running"; }}
          >
            <div className="absolute left-0 top-0 bottom-0 w-16 md:w-24 bg-gradient-to-r from-[var(--hub-black)] to-transparent z-10 pointer-events-none" />
            <div className="absolute right-0 top-0 bottom-0 w-16 md:w-24 bg-gradient-to-l from-[var(--hub-black)] to-transparent z-10 pointer-events-none" />
            <div data-carousel="" className="flex items-center w-max gap-7 md:gap-12" style={{ animation: "scroll 35s linear infinite" }}>
              {/* Apenas companhias aéreas — uso descritivo/factual, sem implicar parceria */}
              {[...Array(2)].flatMap(() => [
                { name: "TAP Air Portugal", alt: "TAP Air Portugal — companhia aérea", src: "/images/Logos/logo_TAP.png", w: 57 },
                { name: "Emirates", alt: "Emirates — companhia aérea", src: "/logos/emirates.png", w: 80 },
                { name: "British Airways", alt: "British Airways — companhia aérea", src: "/images/Logos/logo_british.png", w: 160 },
                { name: "Lufthansa", alt: "Lufthansa — companhia aérea", src: "/images/Logos/logo_luftansa.png", w: 150 },
                { name: "Air France", alt: "Air France — companhia aérea", src: "/images/Logos/logo_airfrance.png", w: 150 },
                { name: "KLM", alt: "KLM — companhia aérea", src: "/logos/klm.png", w: 80 },
                { name: "Iberia", alt: "Iberia — companhia aérea", src: "/images/Logos/logo_iberia.png", w: 100 },
                { name: "Swiss", alt: "Swiss International Air Lines — companhia aérea", src: "/logos/swiss.png", w: 80 },
                { name: "Turkish Airlines", alt: "Turkish Airlines — companhia aérea", src: "/images/Logos/logo_turkish.png", w: 100 },
                { name: "Qatar Airways", alt: "Qatar Airways — companhia aérea", src: "/images/Logos/logo_qatar.png", w: 100 },
                { name: "Air Europa", alt: "Air Europa — companhia aérea", src: "/images/Logos/logo_aireuropa.png", w: 150 },
                { name: "Royal Air Maroc", alt: "Royal Air Maroc — companhia aérea", src: "/images/Logos/logo_airmaroc.png", w: 280 },
                { name: "Aer Lingus", alt: "Aer Lingus — companhia aérea", src: "/images/Logos/logo_aerlingus.png", w: 150 },
                { name: "Air Canada", alt: "Air Canada — companhia aérea", src: "/images/Logos/logo_aircanada.png", w: 150 },
                { name: "Jet2", alt: "Jet2 — companhia aérea", src: "/logos/jet2.png", w: 80 },
              ]).map((logo, i) => (
                <div key={i} className="flex-shrink-0 flex items-center justify-center select-none"
                  style={{ height: "52px", width: "auto", WebkitTouchCallout: "none", userSelect: "none" }}
                  onContextMenu={(e) => e.preventDefault()}>
                  <div className="h-[40px] md:h-[45px] bg-contain bg-center bg-no-repeat"
                    style={{ backgroundImage: `url(${logo.src})`, width: `${(logo as { w?: number }).w || 80}px`, minWidth: "60px", transform: "none" }}
                    role="img" aria-label={logo.alt} draggable={false} onDragStart={(e) => e.preventDefault()} />
                </div>
              ))}
            </div>
          </div>
          <style dangerouslySetInnerHTML={{ __html: `
            [data-carousel] div[role="img"] { max-height:40px!important; transform:none!important; pointer-events:none; -webkit-touch-callout:none; user-select:none; }
            @media(min-width:768px){ [data-carousel] div[role="img"]{ max-height:45px!important; height:45px!important; } }
          `}} />
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  AVALIAÇÕES REAIS — Google reviews (curadoria por objeção)  */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section id="avaliacoes" className="py-16 md:py-24 px-6 border-t border-[var(--hub-line)]">
          <div className="max-w-6xl mx-auto">
            {/* Header */}
            <ScrollReveal>
              <p className="text-[var(--hub-gold)] text-xs tracking-[0.25em] uppercase font-semibold font-body mb-4">{t.reviewsEyebrow}</p>
              <h2 className="text-3xl md:text-5xl font-bold leading-tight" style={{ fontFamily: "var(--font-display)" }}>{t.reviewsTitle}</h2>
              <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
                <Stars label={t.reviewStarsAria} />
                <span className="inline-flex items-center gap-1.5 text-white text-sm md:text-base">
                  <GoogleG className="w-4 h-4" />
                  <span className="font-semibold">{t.reviewsAggregate}</span>
                </span>
                <a
                  href={GOOGLE_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--hub-gold)] text-sm hover:underline rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hub-gold)]"
                >
                  {t.reviewsSeeAll}
                </a>
              </div>
            </ScrollReveal>

            {/* Featured card */}
            <ScrollReveal delay={0.05} className="block mt-10">
              <ReviewCard review={FEATURED_REVIEW} t={t} lang={lang} featured />
            </ScrollReveal>

            {/* Grid — cards 5-7 (Patrizia/Ruth/Zoë) juntos na última fila do desktop */}
            <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
              {GRID_REVIEWS.filter((r) => r.active).map((r, i) => (
                <ScrollReveal key={r.id} delay={i * 0.08}>
                  <ReviewCard review={r} t={t} lang={lang} />
                </ScrollReveal>
              ))}
            </div>

            {/* Footnote */}
            <ScrollReveal delay={0.1}>
              <p className="mt-10 text-[var(--hub-dim)] text-xs text-center max-w-2xl mx-auto leading-relaxed">{t.reviewsFootnote}</p>
            </ScrollReveal>
          </div>
          <style dangerouslySetInnerHTML={{ __html: `
            #avaliacoes .rv { opacity: 0; transform: translateY(24px); transition: opacity .7s cubic-bezier(.25,.1,.25,1), transform .7s cubic-bezier(.25,.1,.25,1); will-change: opacity, transform; }
            #avaliacoes .rv.rv-in { opacity: 1; transform: none; }
            @media (prefers-reduced-motion: reduce) {
              #avaliacoes .rv { opacity: 1 !important; transform: none !important; transition: none !important; }
            }
          `}} />
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  GUARANTEE — Unified commitment + seal + badges            */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <section id="guarantee" className="py-16 md:py-24 px-6" style={{ background: "linear-gradient(180deg, var(--hub-black) 0%, #111111 50%, var(--hub-black) 100%)" }}>
          <div className="max-w-3xl mx-auto text-center">
            {/* Label */}
            <Reveal>
              <p className="text-[var(--hub-gold)] text-xs tracking-[0.25em] uppercase font-semibold font-body mb-4">{t.guaranteeBadge}</p>
            </Reveal>

            {/* Title */}
            <Reveal>
              <h2 className="text-2xl md:text-4xl font-bold leading-tight" style={{ fontFamily: "var(--font-display)" }}>
                {t.commitTitle}
              </h2>
            </Reveal>

            {/* Subtitle — a condição da promessa (número em mono) */}
            <Reveal delay={0.1}>
              <p className="mt-5 text-[#D0D0D0] text-base md:text-lg leading-relaxed max-w-xl mx-auto">
                <MonoNums text={t.guaranteeDesc} />
              </p>
            </Reveal>

            {/* Link para a Política de Espera */}
            <Reveal delay={0.15}>
              <a
                href={POLITICA_ESPERA[lang]}
                className="inline-block mt-4 text-[var(--hub-gold)] text-sm font-medium hover:underline rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hub-gold)]"
              >
                {t.policyLink}
              </a>
            </Reveal>

            {/* 4 guarantee badges — estáticos (sem fades a competir com o carimbo) */}
            <div className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-8">
              {[
                { icon: <Lock className="w-7 h-7 md:w-9 md:h-9" strokeWidth={1.5} />, text: t.badgePrice },
                { icon: <Clock className="w-7 h-7 md:w-9 md:h-9" strokeWidth={1.5} />, text: t.badgePunctual },
                { icon: <ShieldCheck className="w-7 h-7 md:w-9 md:h-9" strokeWidth={1.5} />, text: t.badgeCancel },
                { icon: <Radar className="w-7 h-7 md:w-9 md:h-9" strokeWidth={1.5} />, text: t.badgeFlight },
              ].map((b, i) => (
                <div key={i} className="flex flex-col items-center gap-2 group">
                  <div className="text-[var(--hub-gold)] opacity-80 group-hover:opacity-100 group-hover:-translate-y-1 transition-all duration-200">
                    {b.icon}
                  </div>
                  <p className="text-[#D0D0D0] text-xs md:text-sm font-medium text-center tracking-wide"><MonoNums text={b.text} /></p>
                </div>
              ))}
            </div>

            {/* CTA */}
            <Reveal delay={0.4}>
              <div className="mt-12">
                <button onClick={() => setDrawerOpen(true)}
                  className="inline-flex items-center gap-2 bg-[var(--hub-gold)] text-[var(--hub-black)] text-[13px] font-semibold tracking-[0.15em] uppercase px-10 py-4 hover:bg-[var(--hub-gold)]/90 transition-colors duration-300 cursor-pointer">
                  {t.ctaBook}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  FOOTER                                                     */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <footer className="border-t border-[var(--hub-gold)]/20">
          <div className="max-w-6xl mx-auto px-6 py-14 md:py-16">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
              {/* Col 1 — Brand */}
              <div>
                <Image src="/images/logo.png" alt="HUB Transfer" width={160} height={50} className="h-11 w-auto mb-3" />
                <p className="text-[var(--hub-gold)] text-xs font-medium tracking-wider mb-2">Transfer and Tourism</p>
                <p className="text-[#999] text-xs leading-relaxed mb-4">
                  {RODAPE[lang].frase}
                </p>
                <div className="flex gap-3">
                  <a href={COMPANY.instagram} target="_blank" rel="noopener noreferrer" title="Instagram" className="text-[#888] hover:text-[var(--hub-gold)] transition-colors"><Instagram className="w-4 h-4" /></a>
                  <a href={COMPANY.facebook} target="_blank" rel="noopener noreferrer" title="Facebook" className="text-[#888] hover:text-[var(--hub-gold)] transition-colors"><Facebook className="w-4 h-4" /></a>
                  <a href={WA_URL} target="_blank" rel="noopener noreferrer" title="WhatsApp" className="text-[#888] hover:text-[var(--hub-gold)] transition-colors">
                    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                  </a>
                </div>
              </div>

              {/* Col 2 — Services */}
              <div>
                <p className="text-white text-xs tracking-wider uppercase mb-4 font-semibold">{RODAPE[lang].servicos}</p>
                <ul className="space-y-2 text-[#999] text-xs">
                  {RODAPE[lang].lista.map((x) => <li key={x}>{x}</li>)}
                </ul>
              </div>

              {/* Col 3 — Contact */}
              <div>
                <p className="text-white text-xs tracking-wider uppercase mb-4 font-semibold">{RODAPE[lang].contacto}</p>
                <div className="space-y-2.5 text-xs">
                  <a href={`tel:${COMPANY.whatsapp}`} className="flex items-center gap-2 text-[#999] hover:text-[var(--hub-gold)] transition-colors"><Phone className="w-3.5 h-3.5 text-[var(--hub-gold)]" />{COMPANY.whatsappFormatted}</a>
                  <a href={`mailto:${COMPANY.email}`} className="flex items-center gap-2 text-[#999] hover:text-[var(--hub-gold)] transition-colors"><Mail className="w-3.5 h-3.5 text-[var(--hub-gold)]" />{COMPANY.email}</a>
                  <div className="flex items-center gap-2 text-[#999]"><MapPin className="w-3.5 h-3.5 text-[var(--hub-gold)]" />{COMPANY.location}</div>
                  <a href={WA_URL} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-[#999] hover:text-[var(--hub-gold)] transition-colors">
                    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-[var(--hub-gold)]"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                    WhatsApp
                  </a>
                </div>
              </div>

              {/* Col 4 — Legal & Partners */}
              <div>
                <p className="text-white text-xs tracking-wider uppercase mb-4 font-semibold">{RODAPE[lang].legal}</p>
                <div className="space-y-2.5 text-xs">
                  <a href="/privacidade" className="block text-[#999] hover:text-[var(--hub-gold)] transition-colors">{RODAPE[lang].privacidade}</a>
                  <a href="/termos" className="block text-[#999] hover:text-[var(--hub-gold)] transition-colors">{RODAPE[lang].termos}</a>
                  <a href={POLITICA_ESPERA[lang]} className="block text-[#999] hover:text-[var(--hub-gold)] transition-colors">{RODAPE[lang].espera}</a>
                  <a href="https://www.livroreclamacoes.pt/" target="_blank" rel="noopener noreferrer" className="block text-[#999] hover:text-[var(--hub-gold)] transition-colors">{RODAPE[lang].reclamacoes}</a>
                  <a href="/login" className="block text-[#999] hover:text-[var(--hub-gold)] transition-colors">{RODAPE[lang].area}</a>
                </div>
                <p className="text-[#666] text-[10px] mt-4 font-mono">RNAVT {COMPANY.rnavt} | NIF {COMPANY.nif}</p>
              </div>
            </div>
          </div>

          {/* Bottom bar */}
          <div className="border-t border-[var(--hub-gold)]/15">
            <div className="max-w-6xl mx-auto px-6 py-4 text-center">
              <p className="text-[#666] text-[10px] font-mono leading-relaxed">
                © {new Date().getFullYear()} {COMPANY.legalName} — {RODAPE[lang].direitos}<br />
                RNAVT {COMPANY.rnavt} · NIF {COMPANY.nif} · {RODAPE[lang].licenca}
              </p>
            </div>
          </div>
        </footer>

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  STICKY BOTTOM CTA                                          */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <AnimatePresence>
          {showStickyCta && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.25 }}
              className="fixed bottom-0 left-0 right-0 z-40 p-4 md:hidden"
            >
              <button
                onClick={() => setDrawerOpen(true)}
                className="w-full flex items-center justify-center gap-2 bg-[var(--hub-gold)] text-black text-[13px] font-semibold tracking-[0.15em] uppercase py-4 animate-[subtlePulse_3s_ease-in-out_infinite] cursor-pointer"
              >
                {t.ctaBook}
                <ArrowRight className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* spacer for sticky button on mobile */}
        <div className="h-16 md:hidden" />

        {/* ═══════════════════════════════════════════════════════════ */}
        {/*  BOOKING MODAL — Premium floating card                     */}
        {/* ═══════════════════════════════════════════════════════════ */}
        <AnimatePresence>
          {drawerOpen && (
            <>
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                onClick={() => setDrawerOpen(false)}
                className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[8px]"
              />

              {/* Modal */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                transition={{ duration: 0.3, ease: "easeOut" }}
                className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
              >
                <div
                  className="relative w-full max-w-[480px] max-h-[85vh] overflow-y-auto rounded-2xl pointer-events-auto select-none"
                  style={{
                    // a camada escura vai no próprio fundo: assim cobre sempre a parte visível, também quando a gaveta (mais alta) se desloca
                    backgroundImage: "linear-gradient(rgba(10,10,10,0.88), rgba(10,10,10,0.88)), url(/images/rua01.jpg)",
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    WebkitTouchCallout: "none",
                  }}
                  onContextMenu={(e) => e.preventDefault()}
                  onDragStart={(e) => e.preventDefault()}
                >

                  {/* Content */}
                  <div className="relative z-10 p-6">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-5">
                      <h3 className="text-xl font-bold text-[#F5F5F5]">
                        {lang === "PT" ? "Reserve o seu transfer" : lang === "ES" ? "Reserve su transfer" : lang === "FR" ? "Réservez votre transfert" : lang === "IT" ? "Prenota il tuo transfer" : "Book your transfer"}
                      </h3>
                      <button onClick={() => setDrawerOpen(false)} className="text-[#888] hover:text-[#F5F5F5] transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      {/* Origin — quick button + free text with autocomplete */}
                      <div>
                        <label className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1.5">{lang === "PT" ? "ORIGEM" : lang === "ES" ? "ORIGEN" : lang === "FR" ? "ORIGINE" : lang === "IT" ? "ORIGINE" : "FROM"}</label>
                        <div className="flex gap-1.5 mb-1.5">
                          <button type="button" onClick={() => { setBOriginIsLIS(true); pastilha("origem", "Aeroporto de Lisboa", "Aeroporto Humberto Delgado, Lisboa"); }}
                            className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${bOriginIsLIS ? "border-[var(--hub-gold)]/40 text-[var(--hub-gold)] bg-[var(--hub-gold)]/10" : "border-[var(--hub-line)] text-[#B0B0B0]"}`}>
                            ✈ Aeroporto de Lisboa
                          </button>
                        </div>
                        <input id="drawerOrigin" type="text" value={bOrigin} onChange={(e) => { setBOrigin(e.target.value); setBOriginIsLIS(false); setBOrigemLugar(null); setBOrigemAero(ehAeroporto(e.target.value)); }}
                          placeholder={lang === "PT" ? "Endereço de origem..." : lang === "ES" ? "Dirección de origen..." : lang === "FR" ? "Adresse d'origine..." : lang === "IT" ? "Indirizzo di origine..." : "Pick-up address..."}
                          className="w-full h-[44px] bg-white/[0.06] border border-white/[0.12] rounded-lg px-3 text-[#F5F5F5] text-sm placeholder-[#666] focus:outline-none focus:border-[var(--hub-gold)] transition-colors" />
                        <ErroG c="origem" />
                      </div>

                      {/* Número do voo — SEMPRE visível: obrigatório com a origem num aeroporto; «voo de partida (opcional)» com o destino
                          num aeroporto; nos outros casos opcional, com a ajuda. Vai sempre para o servidor. */}
                      {(
                        <div>
                          <label htmlFor="drawerVoo" className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1.5">{bOrigemAero ? tg.voo : bDestinoAero ? tg.vooPartida : tg.vooOpcional}</label>
                          <input id="drawerVoo" type="text" value={bVoo} onChange={(e) => setBVoo(e.target.value.toUpperCase())} placeholder={tg.vooEx}
                            autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={9}
                            className="w-full h-[44px] bg-white/[0.06] border border-white/[0.12] rounded-lg px-3 text-[#F5F5F5] text-sm placeholder-[#666] focus:outline-none focus:border-[var(--hub-gold)] transition-colors font-mono uppercase" />
                          {!bOrigemAero && !bDestinoAero && <p className="text-[#8a8a8a] text-[11px] mt-1">{tg.vooAjuda}</p>}
                          <ErroG c="voo" />
                        </div>
                      )}

                      {/* Destination — quick buttons + free text with autocomplete */}
                      <div>
                        <label className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1.5">{lang === "PT" ? "DESTINO" : lang === "ES" ? "DESTINO" : lang === "FR" ? "DESTINATION" : lang === "IT" ? "DESTINAZIONE" : "TO"}</label>
                        <div className="flex gap-1.5 mb-1.5 flex-wrap">
                          {[
                            { l: "✈ Aeroporto", v: "Aeroporto de Lisboa", q: "Aeroporto Humberto Delgado, Lisboa" },
                            { l: "🏖 Cascais", v: "Cascais, Portugal", q: "Cascais, Portugal" },
                            { l: "🏰 Sintra", v: "Sintra, Portugal", q: "Sintra, Portugal" },
                          ].map((q) => (
                            <button key={q.l} type="button" onClick={() => pastilha("destino", q.v, q.q)}
                              className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${bDest === q.v ? "border-[var(--hub-gold)]/40 text-[var(--hub-gold)] bg-[var(--hub-gold)]/10" : "border-[var(--hub-line)] text-[#B0B0B0]"}`}>
                              {q.l}
                            </button>
                          ))}
                        </div>
                        <input id="drawerDest" type="text" value={bDest} onChange={(e) => { setBDest(e.target.value); setBDestinoLugar(null); setBDestinoAero(ehAeroporto(e.target.value)); }}
                          placeholder={lang === "PT" ? "Endereço de destino..." : lang === "ES" ? "Dirección de destino..." : lang === "FR" ? "Adresse de destination..." : lang === "IT" ? "Indirizzo di destinazione..." : "Destination address..."}
                          className="w-full h-[44px] bg-white/[0.06] border border-white/[0.12] rounded-lg px-3 text-[#F5F5F5] text-sm placeholder-[#666] focus:outline-none focus:border-[var(--hub-gold)] transition-colors" />
                        <ErroG c="destino" />
                      </div>

                      {/* Data + hora de recolha. Telemóvel (< 640px): empilhadas —
                          o input date do Safari iOS tem largura intrínseca própria e
                          não encolhe numa coluna estreita, ficando por baixo dos
                          seletores. A partir de sm: lado a lado, 55/45.
                          No próprio input: min-w-0 + appearance-none (a largura
                          passa a ser a da célula) e valor alinhado à esquerda
                          (o iOS centra-o por defeito). */}
                      <div className="grid grid-cols-1 sm:grid-cols-[11fr_9fr] gap-3">
                        <div className="min-w-0">
                          <label className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1.5">{lang === "PT" ? "DATA" : lang === "ES" ? "FECHA" : lang === "FR" ? "DATE" : "DATE"}</label>
                          <input type="date" value={bDate} onChange={(e) => setBDate(e.target.value)}
                            className="block w-full min-w-0 appearance-none h-[44px] bg-white/[0.06] border border-white/[0.12] rounded-lg px-3 text-left text-[#F5F5F5] text-sm focus:outline-none focus:border-[var(--hub-gold)] [color-scheme:dark] [&::-webkit-date-and-time-value]:text-left transition-colors" />
                        </div>
                        <div className="min-w-0">
                          <label className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1.5">{bOrigemAero ? tg.horaAterragem : bDestinoAero ? tg.horaRecolha : lang === "PT" ? "HORA" : lang === "ES" ? "HORA" : lang === "FR" ? "HEURE" : lang === "IT" ? "ORA" : "TIME"}</label>
                          <div className="flex items-center gap-1">
                            <select value={bHour} onChange={(e) => setBHour(e.target.value)} aria-label={lang === "PT" ? "Hora" : "Hour"}
                              className="flex-1 min-w-0 h-[44px] bg-white/[0.06] border border-white/[0.12] rounded-lg px-2 text-center text-[#F5F5F5] text-sm focus:outline-none focus:border-[var(--hub-gold)] [color-scheme:dark] transition-colors cursor-pointer">
                              <option value="">--</option>
                              {Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0")).map((h) => <option key={h} value={h}>{h}</option>)}
                            </select>
                            <span className="text-[#888] text-sm">:</span>
                            <select value={bMin} onChange={(e) => setBMin(e.target.value)} aria-label={lang === "PT" ? "Minutos" : "Minutes"}
                              className="flex-1 min-w-0 h-[44px] bg-white/[0.06] border border-white/[0.12] rounded-lg px-2 text-center text-[#F5F5F5] text-sm focus:outline-none focus:border-[var(--hub-gold)] [color-scheme:dark] transition-colors cursor-pointer">
                              {Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0")).map((m) => <option key={m} value={m}>{m}</option>)}
                            </select>
                          </div>
                        </div>
                      </div>
                      <ErroG c="data" />

                      {/* Pax — separate row */}
                      <div>
                        <label className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1.5">{lang === "PT" ? "PASSAGEIROS" : lang === "ES" ? "PASAJEROS" : lang === "FR" ? "PASSAGERS" : lang === "IT" ? "PASSEGGERI" : "PASSENGERS"}</label>
                        <div className="flex gap-1.5">
                          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                            <button key={n} type="button" onClick={() => setBPax(n)}
                              className={`flex-1 h-10 text-sm font-medium rounded-lg transition-colors cursor-pointer ${bPax === n ? "bg-[var(--hub-gold)] text-[var(--hub-black)]" : "bg-white/[0.06] border border-white/[0.12] text-[#B0B0B0]"}`}>
                              {n === 7 ? "7+" : n}
                            </button>
                          ))}
                        </div>
                        {bPax >= 7 && (
                          <div className="flex items-center gap-2 mt-1.5">
                            <label htmlFor="drawerPaxN" className="text-[#B0B0B0] text-[11px]">{tg.quantosPax}</label>
                            <input id="drawerPaxN" type="number" inputMode="numeric" min={7} max={LIMITES.MAX_PAX} value={bPaxN}
                              onChange={(e) => setBPaxN(Math.max(7, Math.min(LIMITES.MAX_PAX, Math.floor(Number(e.target.value) || 7))))}
                              className="w-20 h-9 bg-white/[0.06] border border-white/[0.12] rounded-lg px-2 text-center text-[#F5F5F5] text-sm focus:outline-none focus:border-[var(--hub-gold)] [color-scheme:dark]" />
                          </div>
                        )}
                        <ErroG c="pessoas" />
                      </div>

                      {/* Malas — um só contador de malas GRANDES (decide ligeiro vs
                          carrinha); as de mão ficam implícitas. Linha própria por
                          baixo dos passageiros: lado a lado não cabe a 390px. */}
                      <div>
                        <label className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1.5">{lang === "PT" ? "MALAS" : lang === "ES" ? "MALETAS" : lang === "FR" ? "BAGAGES" : lang === "IT" ? "BAGAGLI" : "BAGS"}</label>
                        <div className="flex gap-1.5">
                          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                            <button key={n} type="button" onClick={() => setBBags(n)}
                              className={`flex-1 h-10 text-sm font-medium rounded-lg transition-colors cursor-pointer ${bBags === n ? "bg-[var(--hub-gold)] text-[var(--hub-black)]" : "bg-white/[0.06] border border-white/[0.12] text-[#B0B0B0]"}`}>
                              {n === 7 ? "7+" : n}
                            </button>
                          ))}
                        </div>
                        <p className="text-[#888] text-[10px] mt-1">{lang === "PT" ? "malas grandes (de porão)" : lang === "ES" ? "maletas grandes (facturadas)" : lang === "FR" ? "grandes valises (en soute)" : lang === "IT" ? "valigie grandi (da stiva)" : "large bags (checked luggage)"}</p>
                        {bBags >= 7 && (
                          <div className="flex items-center gap-2 mt-1.5">
                            <label htmlFor="drawerBagsN" className="text-[#B0B0B0] text-[11px]">{tg.quantasMalas}</label>
                            <input id="drawerBagsN" type="number" inputMode="numeric" min={7} max={LIMITES.MAX_MALAS} value={bBagsN}
                              onChange={(e) => setBBagsN(Math.max(7, Math.min(LIMITES.MAX_MALAS, Math.floor(Number(e.target.value) || 7))))}
                              className="w-20 h-9 bg-white/[0.06] border border-white/[0.12] rounded-lg px-2 text-center text-[#F5F5F5] text-sm focus:outline-none focus:border-[var(--hub-gold)] [color-scheme:dark]" />
                          </div>
                        )}
                        <ErroG c="malasGrandes" />
                      </div>

                      {/* Nome (obrigatório) */}
                      <div>
                        <label htmlFor="drawerNome" className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1.5">{tg.nome}</label>
                        <input id="drawerNome" type="text" value={bNome} onChange={(e) => setBNome(e.target.value)} placeholder={tg.nomeEx} autoComplete="name" maxLength={80}
                          className="w-full h-[44px] bg-white/[0.06] border border-white/[0.12] rounded-lg px-3 text-[#F5F5F5] text-sm placeholder-[#666] focus:outline-none focus:border-[var(--hub-gold)] transition-colors" />
                        <ErroG c="nome" />
                      </div>

                      {/* WhatsApp com indicativo — obrigatório; escondido com o link ?w= (o código já identifica o telefone) */}
                      {!bEntrada && (
                        <div>
                          <label className="text-[var(--hub-gold)] text-[10px] tracking-wider uppercase block mb-1">WHATSAPP</label>
                          <PhoneInput value={bPhone} onChange={setBPhone} defaultCountry="PT" />
                          <ErroG c="telefone" />
                        </div>
                      )}

                      {/* Route info */}
                      {routeInfo && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                          className="flex justify-center gap-8 py-2">
                          <div className="text-center">
                            <div className="text-[var(--hub-gold)] text-lg font-bold" style={{ fontFamily: "var(--font-mono)" }}>{routeInfo.km} km</div>
                            <div className="text-[#888] text-[10px]">{lang === "PT" ? "Distância" : "Distance"}</div>
                          </div>
                          {routeInfo.duration && (
                            <div className="text-center">
                              <div className="text-[var(--hub-gold)] text-lg font-bold" style={{ fontFamily: "var(--font-mono)" }}>~{routeInfo.duration}</div>
                              <div className="text-[#888] text-[10px]">{lang === "PT" ? "Tempo" : "Time"}</div>
                            </div>
                          )}
                        </motion.div>
                      )}

                      {/* CTA */}
                      <button type="button" onClick={enviarPedido} disabled={bEnviar}
                        className="flex items-center justify-center gap-2 w-full h-12 bg-[var(--hub-gold)] text-[var(--hub-black)] text-[13px] font-bold tracking-[0.12em] uppercase rounded-lg hover:bg-[var(--hub-gold)]/90 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait">
                        {bEnviar ? tg.aEnviar : tg.botao}
                        {!bEnviar && <ArrowRight className="w-4 h-4" />}
                      </button>
                      {bAviso && <p role="alert" className="text-center text-[var(--hub-erro)] text-[11px]">{bAviso}</p>}
                      <p className="text-center text-[#888] text-[11px]">{tg.semCompromisso}</p>
                    </div>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* WhatsApp float (desktop) */}
        <a href={WA_URL} target="_blank" rel="noopener noreferrer"
          className="fixed bottom-6 right-6 z-40 w-12 h-12 rounded-full bg-[#25d366] hidden md:flex items-center justify-center hover:scale-110 transition-transform"
          aria-label="WhatsApp">
          <svg viewBox="0 0 24 24" className="w-6 h-6 text-white fill-current">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
          </svg>
        </a>
      </div>
    </>
  );
}
