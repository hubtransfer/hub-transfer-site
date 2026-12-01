"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MapPin, Plane } from "lucide-react";
import { useGoogleMaps } from "@/hooks/useGoogleMaps";
import type { Lugar } from "@/lib/reserva/contrato";
import type { Textos } from "@/lib/reserva/textos";
import * as E from "./estilos";

/* Morada com a pesquisa do Google: guarda o texto, o placeId e as coordenadas (o servidor só aceita lugares do Google).
   Previsões com o AutocompleteService e um token de sessão (uma sessão por escolha); as coordenadas vêm do getDetails.
   IMPORTANTE (erro de 01/12/2026 em produção): o PlacesService escreve as atribuições do Google DENTRO do elemento que recebe.
   Nunca lhe dar um elemento do React: o React deixa de reconhecer os filhos e a página vai abaixo (removeChild). Usa-se um
   <div> solto, fora da página. Qualquer falha do Google (exceção, estado ≠ OK, sem resposta em 10 s) mostra
   «Não conseguimos confirmar esta morada, tente outra vez» e deixa continuar. */

interface Previsao {
  place_id: string;
  description: string;
  structured_formatting?: { main_text: string; secondary_text?: string };
}
interface Detalhes {
  geometry?: { location?: { lat: () => number; lng: () => number } };
}
interface Places {
  AutocompleteService: new () => {
    getPlacePredictions: (
      r: { input: string; sessionToken?: unknown; componentRestrictions?: { country: string | string[] } },
      cb: (p: Previsao[] | null, estado: string) => void,
    ) => void;
  };
  PlacesService: new (el: HTMLElement) => {
    getDetails: (r: { placeId: string; fields: string[]; sessionToken?: unknown }, cb: (d: Detalhes | null, estado: string) => void) => void;
  };
  AutocompleteSessionToken: new () => unknown;
}
const places = (): Places | undefined => (window as unknown as { google?: { maps?: { places?: Places } } }).google?.maps?.places;

const PROCURA_AEROPORTO = "Aeroporto Humberto Delgado, Lisboa";

export default function MoradaGoogle({
  id,
  rotulo,
  valor,
  onChange,
  t,
  aeroporto,
  erro,
}: {
  id: string;
  rotulo: string;
  valor: Lugar | null;
  onChange: (l: Lugar | null) => void;
  t: Textos;
  aeroporto?: boolean; // mostra o atalho «✈ Aeroporto de Lisboa»
  erro?: string;
}) {
  const pronto = useGoogleMaps();
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState<Previsao[]>([]);
  const [aProcurar, setAProcurar] = useState(false);
  const [semNada, setSemNada] = useState(false);
  const [indisponivel, setIndisponivel] = useState(false);
  const [naoConfirmada, setNaoConfirmada] = useState(false);
  const [aConfirmar, setAConfirmar] = useState(false);
  const sessao = useRef<unknown>(null);
  const atribuicoes = useRef<HTMLDivElement | null>(null); // fora da árvore do React
  const idLista = useId();

  // o mapa não carregou ao fim de 8 s: aviso simples
  useEffect(() => {
    if (pronto) return;
    const x = setTimeout(() => setIndisponivel(true), 8000);
    return () => clearTimeout(x);
  }, [pronto]);

  // previsões, 250 ms depois de parar de escrever
  useEffect(() => {
    const P = pronto ? places() : undefined;
    const q = texto.trim();
    if (!P || q.length < 3 || valor) {
      setLista([]);
      setSemNada(false);
      return;
    }
    setAProcurar(true);
    const x = setTimeout(() => {
      try {
        if (!sessao.current) sessao.current = new P.AutocompleteSessionToken();
        new P.AutocompleteService().getPlacePredictions(
          { input: q, sessionToken: sessao.current, componentRestrictions: { country: "pt" } },
          (p, estado) => {
            setAProcurar(false);
            const ok = estado === "OK" && Array.isArray(p) ? p.filter((x) => x && typeof x.place_id === "string").slice(0, 5) : [];
            setLista(ok);
            setSemNada(ok.length === 0);
          },
        );
      } catch {
        setAProcurar(false);
        setSemNada(true);
      }
    }, 250);
    return () => clearTimeout(x);
  }, [texto, pronto, valor]);

  function escolher(p: Previsao) {
    const P = places();
    setNaoConfirmada(false);
    if (!P) return setNaoConfirmada(true);
    if (!atribuicoes.current) atribuicoes.current = document.createElement("div");
    setAConfirmar(true);
    let respondeu = false;
    const falhou = () => {
      respondeu = true;
      sessao.current = null;
      setAConfirmar(false);
      setNaoConfirmada(true);
    };
    const limite = setTimeout(() => {
      if (!respondeu) falhou();
    }, 10_000);
    try {
      new P.PlacesService(atribuicoes.current).getDetails(
        { placeId: p.place_id, fields: ["geometry"], sessionToken: sessao.current ?? undefined },
        (d, estado) => {
          if (respondeu) return; // já passou o limite
          respondeu = true;
          clearTimeout(limite);
          sessao.current = null; // a sessão do Google acaba com a escolha
          try {
            const loc = d?.geometry?.location;
            const lat = loc ? Number(loc.lat()) : NaN;
            const lng = loc ? Number(loc.lng()) : NaN;
            if (estado !== "OK" || !isFinite(lat) || !isFinite(lng)) return falhou();
            setAConfirmar(false);
            setLista([]);
            setTexto("");
            onChange({ texto: p.description, placeId: p.place_id, lat, lng });
          } catch {
            falhou();
          }
        },
      );
    } catch {
      clearTimeout(limite);
      falhou();
    }
  }

  function atalhoAeroporto() {
    const P = places();
    if (!P) return;
    try {
      if (!sessao.current) sessao.current = new P.AutocompleteSessionToken();
      new P.AutocompleteService().getPlacePredictions({ input: PROCURA_AEROPORTO, sessionToken: sessao.current }, (p, estado) => {
        if (estado === "OK" && p?.[0]?.place_id) escolher({ ...p[0], description: t.aeroportoLisboa });
        else setTexto(PROCURA_AEROPORTO);
      });
    } catch {
      setTexto(PROCURA_AEROPORTO);
    }
  }

  const idErro = erro ? `${id}-erro` : undefined;

  return (
    <div>
      <label htmlFor={id} className={E.rotuloCampo}>
        {rotulo}
      </label>
      {valor ? (
        <div className="flex items-start justify-between gap-3 min-h-[44px] rounded-lg border border-[var(--hub-line-campo)] bg-[var(--hub-graphite)] px-3 py-2.5">
          <span className="flex items-start gap-2 text-[var(--hub-white)] text-base leading-snug">
            {valor.texto === t.aeroportoLisboa ? (
              <Plane className="w-4 h-4 mt-1 text-[var(--hub-gold-texto)] flex-shrink-0" strokeWidth={2} />
            ) : (
              <MapPin className="w-4 h-4 mt-1 text-[var(--hub-gold-texto)] flex-shrink-0" strokeWidth={2} />
            )}
            {valor.texto}
          </span>
          <button
            type="button"
            id={id}
            aria-label={`${t.mudar}: ${rotulo}`}
            onClick={() => onChange(null)}
            className="text-[var(--hub-gold-texto)] text-sm font-semibold underline underline-offset-2 cursor-pointer flex-shrink-0 py-0.5"
          >
            {t.mudar}
          </button>
        </div>
      ) : (
        <>
          {aeroporto && pronto && (
            <div className="flex gap-1.5 mb-1.5">
              <button type="button" onClick={atalhoAeroporto} className={`${E.pastilha(false)} cursor-pointer`}>
                ✈ {t.aeroportoLisboa}
              </button>
            </div>
          )}
          <input
            id={id}
            type="text"
            autoComplete="off"
            role="combobox"
            aria-expanded={lista.length > 0}
            aria-controls={idLista}
            aria-autocomplete="list"
            aria-invalid={!!erro}
            aria-describedby={idErro}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={t.pesquisarMorada}
            disabled={!pronto}
            className={E.campo}
          />
          {lista.length > 0 && (
            <ul id={idLista} role="listbox" className="mt-1.5 rounded-lg border border-[var(--hub-line-campo)] bg-[var(--hub-graphite)] overflow-hidden">
              {lista.map((p) => (
                <li key={p.place_id} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onClick={() => escolher(p)}
                    className="w-full text-left px-3 py-2.5 border-b border-[var(--hub-line)] last:border-b-0 hover:bg-[var(--hub-gold-fundo)] focus-visible:bg-[var(--hub-gold-fundo)] focus:outline-none cursor-pointer"
                  >
                    <span className="block text-[var(--hub-white)] text-sm font-semibold">{p.structured_formatting?.main_text || p.description}</span>
                    {p.structured_formatting?.secondary_text && (
                      <span className="block text-[var(--hub-muted)] text-xs">{p.structured_formatting.secondary_text}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {aProcurar && texto.trim().length >= 3 && <p className="text-[var(--hub-dim)] text-xs mt-1">{t.aProcurar}</p>}
          {!aProcurar && semNada && <p className="text-[var(--hub-muted)] text-xs mt-1">{t.semResultados}</p>}
          {!pronto && indisponivel && <p className="text-[var(--hub-muted)] text-xs mt-1">{t.mapaIndisponivel}</p>}
          {aConfirmar && <p className="text-[var(--hub-dim)] text-xs mt-1">{t.aProcurar}</p>}
          {naoConfirmada && (
            <p role="alert" className={E.erro}>
              {t.moradaNaoConfirmada}
            </p>
          )}
        </>
      )}
      {erro && (
        <p id={idErro} role="alert" className={E.erro}>
          {erro}
        </p>
      )}
    </div>
  );
}
