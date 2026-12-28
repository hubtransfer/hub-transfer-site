"use client";

import { avisarSeRecusada } from "@/lib/motoristaSessao";
import { Phone } from "lucide-react";
import Icone from "@/components/shared/Icone";
import { useState } from "react";
import { HUB_CENTRAL_URL } from "@/lib/trips";
import { crachaParam } from "@/lib/cracha";
import ReferenciaCopiar from "./ReferenciaCopiar";
import VooLink from "./VooLink";
import { normalizarRef, respostaReferencia, type RespostaReferencia, type ResultadoReferencia } from "@/lib/procurarReferencia";

/* Pesquisa por REFERÊNCIA no painel do gestor (/admin/trips, só papel admin): a referência da operadora (Talixo, Heycars, World
   Transfer…) ou a nossa (HUB-…, W-…, M-…), inteira ou só uma parte, em TODAS as viagens (também as antigas), pelo
   action=procurarReferencia com o crachá. Enquanto o backend não tiver a acção: «Pesquisa indisponível de momento». */

const ERROS: Record<string, string> = {
  sem_acesso: "Sem acesso: a pesquisa é só para o gestor.",
  curto: "Escreva pelo menos 3 letras ou números.",
  invalido: "Referência demasiado longa (máximo 40).",
  ocupado: "O servidor está ocupado. Tente outra vez.",
  indisponivel: "Pesquisa indisponível de momento.",
};

function corEstado(e: string): string {
  if (/CANCEL/.test(e)) return "bg-[#7F1D1D]/50 text-txt-vermelho";
  if (/NO.?SHOW/.test(e)) return "bg-[#7F1D1D]/50 text-txt-vermelho";
  if (/CONCLU|FINALIZ/.test(e)) return "bg-[#22C55E]/10 text-txt-verde";
  return "bg-zinc-800 text-zinc-300";
}
const nomeEstado = (e: string) =>
  /CANCEL/.test(e) ? "Cancelada" : /NO.?SHOW/.test(e) ? "No-show" : /CONCLU|FINALIZ/.test(e) ? "Concluída" : e ? e.charAt(0) + e.slice(1).toLowerCase() : "Por fazer";
const euros = (v: number | null, moeda: string) =>
  v === null ? "—" : new Intl.NumberFormat("pt-PT", { style: "currency", currency: moeda || "EUR", minimumFractionDigits: Number.isInteger(v) ? 0 : 2 }).format(v);

function Cartao({ r }: { r: ResultadoReferencia }) {
  return (
    <li className="rounded-xl border border-hub-gold/10 bg-hub-black-card p-3 text-sm" data-testid="resultado-referencia">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <ReferenciaCopiar referencia={r.referencia || r.id} className="flex-1" />
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${corEstado(r.estado)}`}>{nomeEstado(r.estado)}</span>
      </div>
      <p className="mt-1 text-[11px] text-texto-2 font-mono">
        {r.operadora || "—"}
        {r.referencia && r.id && r.id !== r.referencia ? ` · ${r.id}` : ""}
      </p>
      <p className="mt-2 text-base font-bold text-white break-words">{r.cliente || "—"}</p>
      <p className="mt-1 font-mono text-xs text-[#D4A017]">
        {r.data || "sem data"}
        {r.hora ? ` · ${r.hora}` : ""}
      </p>
      {r.voo && <VooLink voo={r.voo} className="mt-1 text-xs" />}
      <p className="mt-2 text-zinc-300 break-words">
        {r.origem || "—"} <span className="text-texto-2">→</span> {r.destino || "—"}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-texto-2">
          Motorista: <span className="text-txt-oliva">{r.motorista || "—"}</span>
        </span>
        <span className="font-mono text-sm font-bold text-[#F0D030]">{euros(r.valor, r.moeda)}</span>
      </div>
      {r.telefone && (
        <div className="mt-3 flex gap-2">
          <a href={`tel:+${r.telefone}`} className="flex-1 min-h-10 inline-flex items-center justify-center rounded-lg border border-zinc-700 text-xs font-semibold text-white hover:border-[#D4A017]/50">
            <Icone de={Phone} className="mr-1.5" />Ligar
          </a>
          <a
            href={`https://wa.me/${r.telefone}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 min-h-10 inline-flex items-center justify-center rounded-lg bg-[#25D366]/15 border border-[#25D366]/40 text-xs font-semibold text-[#25D366]"
          >
            WhatsApp
          </a>
        </div>
      )}
    </li>
  );
}

export default function ProcurarReferencia() {
  const [q, setQ] = useState("");
  const [aProcurar, setAProcurar] = useState(false);
  const [r, setR] = useState<RespostaReferencia | null>(null);

  async function procurar(e?: React.FormEvent) {
    e?.preventDefault();
    const n = normalizarRef(q);
    if (n.length < 3) return setR({ ok: false, estado: "curto" });
    if (n.length > 40) return setR({ ok: false, estado: "invalido" });
    setAProcurar(true);
    let resposta: RespostaReferencia;
    try {
      const res = await fetch(`${HUB_CENTRAL_URL}?action=procurarReferencia&q=${encodeURIComponent(q.trim())}&t=${Date.now()}${crachaParam()}`, {
        redirect: "follow",
        cache: "no-store",
        signal: AbortSignal.timeout(30_000),
      });
      const texto = await res.text();
      try {
        const j = JSON.parse(texto);
        avisarSeRecusada(j);
        resposta = respostaReferencia(j);
      } catch {
        resposta = { ok: false, estado: "indisponivel" };
      }
    } catch {
      resposta = { ok: false, estado: "indisponivel" };
    }
    setR(resposta);
    setAProcurar(false);
  }

  return (
    <section aria-label="Procurar por referência" className="flex flex-col justify-center rounded-2xl border border-white/10 bg-[#141414] p-3">
      <form onSubmit={procurar} className="flex gap-2" role="search">
        <label htmlFor="procurar-ref" className="sr-only">
          Procurar por referência
        </label>
        <input
          id="procurar-ref"
          type="search"
          value={q}
          onChange={(x) => setQ(x.target.value)}
          placeholder="Referência (TLX…, HEY…, W-…)"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={60}
          className="min-w-0 flex-1 min-h-11 rounded-lg border border-white/15 bg-black px-3 font-mono text-sm text-white placeholder-zinc-600 focus:outline-none focus:border-[#D4A017]"
        />
        <button type="submit" disabled={aProcurar} className="min-h-11 shrink-0 rounded-lg bg-[#D4A017] px-4 text-sm font-bold text-black disabled:opacity-60">
          {aProcurar ? "A procurar…" : "Procurar"}
        </button>
      </form>
      {r && !r.ok && (
        <p role="alert" className="mt-2 text-sm text-[#F08A80]">
          {ERROS[r.estado]}
        </p>
      )}
      {r && r.ok && r.total === 0 && (
        <p role="status" className="mt-2 text-sm text-texto-2">
          Nenhuma viagem com esta referência
        </p>
      )}
      {r && r.ok && r.resultados.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-xs text-texto-2" role="status">
              {r.total === 1 ? "1 viagem" : `${r.total} viagens`}
              {r.mais ? ` · mostram-se as ${r.resultados.length} mais recentes` : ""}
            </p>
            <button type="button" onClick={() => setR(null)} className="text-xs text-texto-2 hover:text-white">
              Fechar
            </button>
          </div>
          <ul className="flex flex-col gap-2">
            {r.resultados.map((x, i) => (
              <Cartao key={`${x.rowIndex ?? i}-${x.id}`} r={x} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
