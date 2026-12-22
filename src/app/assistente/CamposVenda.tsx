"use client";

// 14/12: o campo de morada (o Google) e o número com − e +, partilhados pelo «Fechar a venda» e pelo orçamento rápido.

import { useEffect, useId, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useGoogleMaps } from "@/hooks/useGoogleMaps";
import { CAMPOS_GOOGLE, ehAeroporto, escolhaDoSitio, procurarSitio, type SitioGoogle } from "@/lib/reserva/google";
import type { LugarVenda } from "@/lib/crm/venda";
import { HORAS_5MIN } from "@/lib/venda/orcamento";
import { BOTAO_PEQUENO, CAMPO } from "./estilo";

// ── O campo de morada (o Google, como na gaveta do site) ─────────

type AC = { addListener: (e: string, cb: () => void) => void; getPlace: () => SitioGoogle };
type GM = { maps: { places?: { Autocomplete: new (el: HTMLInputElement, o: Record<string, unknown>) => AC }; event: { clearInstanceListeners: (i: unknown) => void } } };
const LISBOA_BIAS = { north: 39.17, south: 38.27, east: -8.56, west: -9.72 };

export function LugarCampo({
  id,
  rotulo,
  valor,
  onEscolher,
  erro,
  semAtalho,
  exemplo = "Hotel, morada ou restaurante",
  dica = "Escolha uma sugestão do Google para o preço automático.",
}: {
  id: "origem" | "destino" | "mesa";
  /** 14/12: no orçamento rápido o «Aeroporto» é um botão grande por baixo; o pequeno sai */
  semAtalho?: boolean;
  /** 22/12: o texto de exemplo e a dica por baixo (o preço de um jantar ou passeio não depende da morada) */
  exemplo?: string;
  dica?: string;
  rotulo: string;
  valor: LugarVenda | null;
  onEscolher: (l: LugarVenda | null, aeroporto: boolean) => void;
  erro?: string;
}) {
  const idCampo = useId(); // 22/12: pode haver mais de um formulário aberto na página
  const google = useGoogleMaps();
  const el = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState(valor?.texto || "");
  const [aProcurar, setAProcurar] = useState(false);
  const fim = useRef(onEscolher);
  useEffect(() => {
    fim.current = onEscolher;
  });

  useEffect(() => {
    if (!google || !el.current) return;
    const gm = (window as unknown as { google?: GM }).google;
    if (!gm?.maps?.places) return;
    const ac = new gm.maps.places.Autocomplete(el.current, {
      types: ["establishment", "geocode"],
      componentRestrictions: { country: "pt" },
      bounds: LISBOA_BIAS,
      strictBounds: false,
      fields: CAMPOS_GOOGLE,
    });
    ac.addListener("place_changed", () => {
      const t = el.current?.value || "";
      const e = escolhaDoSitio(ac.getPlace(), t);
      setTexto(e?.lugar.texto || t);
      fim.current(e ? e.lugar : t.trim() ? { texto: t.trim() } : null, e ? e.aeroporto : ehAeroporto(t));
    });
    return () => gm.maps.event.clearInstanceListeners(ac);
  }, [google]);

  const aeroporto = async () => {
    const t = "Aeroporto de Lisboa";
    setTexto(t);
    setAProcurar(true);
    fim.current({ texto: t }, true);
    const e = await procurarSitio("Aeroporto Humberto Delgado Lisboa", t);
    setAProcurar(false);
    if (e) fim.current(e.lugar, true);
  };

  const confirmado = !!valor && "placeId" in valor && !!valor.placeId;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={idCampo} className="text-sm font-semibold">
          {rotulo}
        </label>
        {!semAtalho && <button type="button" data-testid={`pastilha-aeroporto-${id}`} onClick={aeroporto} className={`${BOTAO_PEQUENO} h-8 text-xs`}>
          ✈️ Aeroporto
        </button>}
      </div>
      <input
        ref={el}
        id={idCampo}
        data-testid={`lugar-${id}`}
        value={texto}
        autoComplete="off"
        placeholder={exemplo}
        onChange={(e) => {
          const t = e.target.value;
          setTexto(t);
          // escrito à mão (sem escolher no Google): segue só o texto — sem preço automático pelas zonas
          onEscolher(t.trim() ? { texto: t.trim() } : null, ehAeroporto(t));
        }}
        className={`${CAMPO} h-11`}
      />
      {erro ? (
        <p role="alert" className="text-xs text-[var(--erro)]">
          {erro}
        </p>
      ) : aProcurar ? (
        <p className="text-xs text-[var(--fraco)]">A confirmar no Google…</p>
      ) : texto.trim() ? (
        <p data-testid={`lugar-${id}-estado`} className="text-xs text-[var(--fraco)]">
          {confirmado ? "📍 Confirmado no Google" : dica}
        </p>
      ) : null}
    </div>
  );
}

// ── Um número com − e + (pessoas, malas) ─────────────────────────

export function Numero({ rotulo, valor, min, max, onValor, testid }: { rotulo: string; valor: number; min: number; max: number; onValor: (n: number) => void; testid: string }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--linha)] bg-white/[0.03] px-3 py-1.5">
      <span className="text-sm">{rotulo}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Menos ${rotulo.toLowerCase()}`} data-testid={`${testid}-menos`} disabled={valor <= min} onClick={() => onValor(valor - 1)} className={`${BOTAO_PEQUENO} size-9 px-0`}>
          <Minus aria-hidden className="size-4" />
        </button>
        <span data-testid={testid} className="crm-mono w-6 text-center text-base font-semibold">
          {valor}
        </span>
        <button type="button" aria-label={`Mais ${rotulo.toLowerCase()}`} data-testid={`${testid}-mais`} disabled={valor >= max} onClick={() => onValor(valor + 1)} className={`${BOTAO_PEQUENO} size-9 px-0`}>
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}


// ── A hora, de 5 em 5 minutos (decisão do Junior, 14/12) ─────────

export function SeletorHora({ valor, onValor, testid, id }: { valor: string; onValor: (h: string) => void; testid: string; id?: string }) {
  return (
    <select id={id} data-testid={testid} value={valor} onChange={(e) => onValor(e.target.value)} className={`${CAMPO} crm-mono h-11`}>
      <option value="">—:—</option>
      {HORAS_5MIN.map((h) => (
        <option key={h} value={h}>
          {h}
        </option>
      ))}
    </select>
  );
}
