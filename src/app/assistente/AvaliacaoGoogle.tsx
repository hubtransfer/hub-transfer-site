"use client";

// 16/12 (pedido do Junior; backend: _pedidos/2026-12-16-avaliacao-google.md): a avaliação no Google pedida no cartão do cliente.
// «Pedir avaliação no Google» → crmGooglePedir (a mensagem 1, com o link, sai pelo WhatsApp da HUB, o mesmo caminho do link do orçamento).
// «Cliente avaliou» → crmGoogleAvaliou (a mensagem 2, o agradecimento; só uma vez por cliente). Um toque e envia: sem ecrãs a mais.
// Com nota < 5, o botão 1 aparece apagado («Trate primeiro do que correu mal») e a assistente pode ativá-lo à mão.

import { useState } from "react";
import { CircleCheck, Star } from "lucide-react";
import { CrmErro, agoraLisboa, ehSessaoRecusada, faseGoogle, type Cartao, type EstadoGoogle, type RespostaBase, type RespostaGoogle } from "@/lib/crm/crm";
import { BOTAO, BOTAO_LINHA } from "./estilo";

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;

/** «yyyy-MM-dd HH:mm» → «16/12 às 10:20» (só o dia, se não houver hora). */
export function quandoGoogle(s: string | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(String(s || ""));
  if (!m) return "";
  return `${m[3]}/${m[2]}${m[4] ? ` às ${m[4]}` : ""}`;
}

/** O selo do estado: «⭐ Avaliação pedida · 16/12 às 10:20» ou «✅ Avaliou no Google». Nada se nunca foi pedida. */
export function SeloGoogle({ g }: { g: EstadoGoogle | null | undefined }) {
  const fase = faseGoogle(g);
  if (fase === "nada") return null;
  if (fase === "avaliou")
    return (
      <p data-testid="google-estado" data-fase="avaliou" className="inline-flex w-fit items-center gap-1.5 rounded-md border border-emerald-400/40 bg-emerald-500/10 px-2 py-1 text-sm font-medium text-emerald-300">
        ✅ Avaliou no Google
      </p>
    );
  const q = quandoGoogle(g?.pedidaEm);
  return (
    <p data-testid="google-estado" data-fase="pedida" className="inline-flex w-fit items-center gap-1.5 rounded-md border border-[var(--ouro)]/50 bg-[var(--ouro-suave)] px-2 py-1 text-sm font-medium text-[var(--ouro)]">
      ⭐ Avaliação pedida{q ? ` · ${q}` : ""}
    </p>
  );
}

type Envio = { estado: "parado" | "a-enviar" | "feito" | "erro"; msg: string };

export function BotoesGoogle({
  cliente: c,
  pedir,
  onMudou,
}: {
  cliente: Cartao;
  pedir: Pedir;
  /** o estado novo; «tipo» = o que conta nos números do dia (null = não conta: o «enviar outra vez» ou o que o servidor já tinha) */
  onMudou: (g: EstadoGoogle, tipo: "pedida" | "feita" | null) => void;
}) {
  const fase = faseGoogle(c.google);
  const notaBaixa = typeof c.nota === "number" && c.nota > 0 && c.nota < 5;
  const [ativado, setAtivado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [envio, setEnvio] = useState<Envio>({ estado: "parado", msg: "" });
  const aEnviar = envio.estado === "a-enviar";
  const apagado = fase === "nada" && notaBaixa && !ativado;

  const enviar = async (accao: "crmGooglePedir" | "crmGoogleAvaliou", outraVez = false) => {
    if (aEnviar) return;
    setConfirmar(false);
    setEnvio({ estado: "a-enviar", msg: "" });
    const pedida = accao === "crmGooglePedir";
    try {
      const r = await pedir<RespostaGoogle>({
        action: accao,
        ref: c.ref,
        ...(pedida && outraVez ? { outraVez: true } : {}),
        ...(pedida && notaBaixa ? { apesarNota: true } : {}),
      });
      if (r.ensaio) {
        setEnvio({ estado: "feito", msg: "Ensaio: a mensagem não foi enviada." });
        return;
      }
      const agora = agoraLisboa();
      const g: EstadoGoogle = r.google || (pedida ? { ...c.google, pedidaEm: agora } : { ...c.google, avaliouEm: agora });
      onMudou(g, outraVez ? null : pedida ? "pedida" : "feita");
      setEnvio({ estado: "feito", msg: r.enviado === false ? String(r.message || "Marcado. A mensagem não saiu.") : "Enviado ✓" });
    } catch (e) {
      if (ehSessaoRecusada(e)) return;
      // o servidor já tinha (outro aparelho, ou o OK automático do cliente): mostra o estado dele
      const g = e instanceof CrmErro ? (e.resposta.google as EstadoGoogle | undefined) : undefined;
      if (g && typeof g === "object") onMudou(g, null);
      setEnvio({ estado: "erro", msg: e instanceof CrmErro ? e.message : "Erro no sistema. Tente outra vez." });
    }
  };

  const aviso = envio.msg ? (
    <p data-testid="google-envio" role={envio.estado === "erro" ? "alert" : "status"} className={`text-sm ${envio.estado === "erro" ? "text-[var(--erro)]" : "font-semibold text-emerald-300"}`}>
      {envio.msg}
    </p>
  ) : null;

  // já avaliou: nada a fazer (o selo «✅ Avaliou no Google» está nos factos); só o «Enviado ✓» do toque
  if (fase === "avaliou") return aviso ? <div data-testid="google">{aviso}</div> : null;

  return (
    <div data-testid="google" className="flex flex-col gap-2">
      <button
        type="button"
        data-testid="google-pedir"
        disabled={aEnviar || fase === "pedida" || apagado}
        onClick={() => enviar("crmGooglePedir")}
        className={`${BOTAO_LINHA} h-12 w-full text-base`}
      >
        <Star aria-hidden className="size-4 text-[var(--ouro)]" strokeWidth={2.5} />
        {aEnviar && fase === "nada" ? "A enviar…" : "Pedir avaliação no Google"}
      </button>

      {apagado && (
        <div data-testid="google-nota-baixa" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
          <span className="text-orange-300">Trate primeiro do que correu mal.</span>
          <button type="button" data-testid="google-ativar" onClick={() => setAtivado(true)} className="min-h-9 cursor-pointer text-[var(--fraco)] underline underline-offset-2 hover:text-[var(--texto)]">
            Ativar o botão
          </button>
        </div>
      )}

      {fase === "pedida" && (
        <>
          <button
            type="button"
            data-testid="google-avaliou"
            disabled={aEnviar}
            onClick={() => enviar("crmGoogleAvaliou")}
            className={`${BOTAO} h-12 w-full border-2 border-emerald-400/60 bg-emerald-500/10 text-base font-bold text-emerald-300`}
          >
            <CircleCheck aria-hidden className="size-4" strokeWidth={2.5} />
            {aEnviar && !confirmar ? "A enviar…" : "Cliente avaliou"}
          </button>
          {confirmar ? (
            <div data-testid="google-confirmar" role="group" aria-label="Enviar o link outra vez?" className="flex flex-wrap items-center gap-2 rounded-lg bg-[var(--elevado)] px-3 py-2 text-sm">
              <span className="mr-auto">Enviar o link outra vez?</span>
              <button type="button" data-testid="google-confirmar-sim" disabled={aEnviar} onClick={() => enviar("crmGooglePedir", true)} className={`${BOTAO_LINHA} h-9 px-3 text-sm`}>
                Sim, enviar
              </button>
              <button type="button" data-testid="google-confirmar-nao" onClick={() => setConfirmar(false)} className={`${BOTAO_LINHA} h-9 px-3 text-sm`}>
                Não
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-testid="google-outra-vez"
              disabled={aEnviar}
              onClick={() => setConfirmar(true)}
              className="min-h-9 w-fit cursor-pointer self-end text-sm text-[var(--fraco)] underline underline-offset-2 hover:text-[var(--texto)] disabled:opacity-40"
            >
              enviar outra vez
            </button>
          )}
        </>
      )}
      {aviso}
    </div>
  );
}
