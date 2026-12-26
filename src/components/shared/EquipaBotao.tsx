"use client";

import { useCallback, useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { quandoMudou, type RespostaEquipa } from "@/lib/reserva/equipa";

/* «Equipa a trabalhar» (Frente A): o interruptor dos painéis (admin /admin/trips — Junior e Roberta — e CRM /assistente).
   Ligada (verde): os pedidos da /reserva seguem para a equipa. Desligada (vermelho): os pedidos ficam na fila e o cliente vê
   «a equipa responde-lhe a partir das {h}h» (o campo «volta às __h» é opcional e só conta ao desligar).
   Mostra quem mudou e quando, e «N pedidos à espera · N 🔥» (🔥 = pediram prioridade). Lê de novo de minuto a minuto. */

const HORAS = Array.from({ length: 24 }, (_, h) => h);

async function chamar(corpo: Record<string, unknown>): Promise<RespostaEquipa> {
  try {
    const r = await fetch("/api/reserva/equipa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), cache: "no-store" });
    return (await r.json()) as RespostaEquipa;
  } catch {
    return { ok: false, estado: "ocupado" };
  }
}

const ERROS: Record<string, string> = {
  sem_acesso: "Sem acesso a este botão (só admin e assistente).",
  ocupado: "O servidor está ocupado. Tente outra vez.",
};

export default function EquipaBotao({ cracha, tema = "escuro", compacto = false, curto = false }: { cracha: string; tema?: "escuro" | "claro"; compacto?: boolean; /** no telemóvel, só o botão e quantos esperam */ curto?: boolean }) {
  const [e, setE] = useState<RespostaEquipa | null>(null);
  const [aMudar, setAMudar] = useState(false);
  const [perguntar, setPerguntar] = useState(false); // ao desligar: «volta às __h»
  const [volta, setVolta] = useState("");
  const [erro, setErro] = useState("");

  const ler = useCallback(async () => {
    if (!cracha) return;
    const r = await chamar({ cracha });
    if (r.ok) {
      setE(r);
      setErro("");
    } else setErro(ERROS[r.estado || ""] || "Não foi possível ler o estado da equipa.");
  }, [cracha]);

  useEffect(() => {
    void ler();
    const x = setInterval(() => {
      if (!document.hidden) void ler();
    }, 60_000);
    return () => clearInterval(x);
  }, [ler]);

  async function mudar(equipa: "ligada" | "desligada") {
    setAMudar(true);
    setErro("");
    const r = await chamar({ cracha, equipa, ...(equipa === "desligada" ? { volta } : {}) });
    setAMudar(false);
    if (r.ok) {
      setE(r);
      setPerguntar(false);
      setVolta("");
    } else if (r.estado === "so_ver") {
      setPerguntar(false);
      setErro(r.message || "Pode ver a equipa, mas não mudar.");
    } else setErro(ERROS[r.estado || ""] || "Não foi possível mudar. Tente outra vez.");
  }

  if (!cracha) return null;
  const soVer = !!e?.soVer; // 26/12: o vendedor
  const ligada = e?.equipa === "ligada";
  const claro = tema === "claro";
  const caixa = claro ? "bg-white border-[#e5e5e0] text-[#0b0c0c]" : "bg-[#141414] border-white/10 text-white";
  const fraco = claro ? "text-[#555]" : "text-zinc-400";
  const cor = !e ? (claro ? "bg-[#eee] text-[#555]" : "bg-zinc-800 text-zinc-300") : ligada ? "bg-[#15803d] text-white" : "bg-[#b42318] text-white";

  return (
    <section className={`rounded-2xl border ${compacto ? "p-2 max-sm:border-0 max-sm:bg-transparent max-sm:p-0" : "p-3"} ${curto && (perguntar || erro) ? "max-sm:basis-full" : ""} ${caixa}`} aria-label="Equipa a trabalhar" data-equipa={e?.equipa || "?"}>
      <div className={`flex items-center gap-3 ${compacto ? "" : "flex-wrap"}`}>
        <button
          type="button"
          onClick={() => (ligada ? setPerguntar((x) => !x) : e && mudar("ligada"))}
          disabled={!e || aMudar || soVer}
          title={soVer ? "Pode ver a equipa, mas não mudar." : undefined}
          aria-pressed={ligada}
          className={`inline-flex ${compacto ? "min-h-10 text-sm" : "min-h-12 text-base"} items-center whitespace-nowrap gap-2.5 rounded-xl px-4 font-bold transition ${soVer ? "cursor-not-allowed" : "active:scale-[0.98] disabled:opacity-60"} ${curto ? "max-sm:gap-1.5 max-sm:px-2.5 max-sm:text-[13px]" : ""} ${cor}`}
        >
          <span className={`h-3 w-3 rounded-full ${!e ? "bg-zinc-400" : ligada ? "bg-white motion-safe:animate-pulse" : "bg-white/80"}`} aria-hidden="true" />
          Equipa · {!e ? "…" : ligada ? "Ligada" : "Desligada"}
          {soVer && <Lock aria-hidden data-testid="equipa-so-ver" className="size-4" strokeWidth={2.5} />}
          {curto && (e?.espera ?? 0) > 0 && <span data-testid="equipa-espera" className="rounded-full bg-black/25 px-1.5 text-xs sm:hidden">{e?.espera}<span className="sr-only"> à espera</span></span>}
        </button>
        {e && (
          <div className={`${compacto ? "min-w-0 text-xs" : "text-sm"} ${curto ? "max-sm:hidden" : ""} leading-snug ${fraco}`}>
            <p className={`font-semibold ${claro ? "text-[#0b0c0c]" : "text-white"}`} data-testid="equipa-fila">
              {e.espera ?? 0} {e.espera === 1 ? "pedido" : "pedidos"} à espera · {e.prioridade ?? 0} 🔥
            </p>
            <p>
              {!ligada && typeof e.volta === "number" ? `Volta às ${e.volta}h · ` : ""}
              {e.mudouPor ? `Mudou: ${e.mudouPor}` : ""}
              {e.mudouEm ? ` · ${quandoMudou(e.mudouEm)}` : ""}
            </p>
          </div>
        )}
      </div>
      {perguntar && ligada && !soVer && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="equipa-volta" className="text-sm font-semibold">
            Volta às
          </label>
          <select
            id="equipa-volta"
            value={volta}
            onChange={(x) => setVolta(x.target.value)}
            className={`min-h-11 rounded-lg border px-2 text-base ${claro ? "border-[#ccc] bg-white" : "border-white/20 bg-black text-white"}`}
          >
            <option value="">— (opcional)</option>
            {HORAS.map((h) => (
              <option key={h} value={String(h)}>
                {h}h
              </option>
            ))}
          </select>
          <button type="button" onClick={() => mudar("desligada")} disabled={aMudar} className="min-h-11 rounded-xl bg-[#b42318] px-4 text-sm font-bold text-white disabled:opacity-60">
            Desligar
          </button>
          <button type="button" onClick={() => setPerguntar(false)} className={`min-h-11 rounded-xl border px-4 text-sm font-semibold ${claro ? "border-[#ccc]" : "border-white/20"}`}>
            Cancelar
          </button>
        </div>
      )}
      {erro && (
        <p role="alert" className={`mt-2 text-sm ${claro ? "text-[#b42318]" : "text-[#F08A80]"}`}>
          {erro}
        </p>
      )}
    </section>
  );
}

/** No painel admin: o crachá da sessão (hub_session), lido só depois de montar (no servidor não há sessão). */
export function EquipaBotaoSessao() {
  const [cracha, setCracha] = useState("");
  useEffect(() => {
    void import("@/lib/cracha").then((m) => setCracha(m.crachaAtual()));
  }, []);
  return <EquipaBotao cracha={cracha} />;
}
