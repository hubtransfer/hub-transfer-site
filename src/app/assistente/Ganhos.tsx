"use client";

// 22/12: o quadro dos ganhos, sempre à vista no topo do CRM. Pede ao abrir, quando uma venda passa a «Pago» e, com a página à vista, no
// máximo de 2 em 2 minutos. Nunca atrasa a fila; se falhar, fica o último valor. A altura não muda ao chegar (os botões de baixo não saltam).

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { CrmErro, type RespostaBase } from "@/lib/crm/crm";
import {
  EVENTO_VENDA_PAGA,
  euros,
  ganhoHoje,
  ganhoMes,
  semGanhos,
  textoMotivoMeta,
  textoPasseios,
  textoPorDefinir,
  textoPremioHoje,
  type GanhosPessoa,
  type RespostaGanhos,
} from "@/lib/crm/ganhos";
import { CARTAO } from "./estilo";

type Pedir = <T extends RespostaBase>(corpo: Record<string, unknown>) => Promise<T>;
const DE_QUANTO_EM_QUANTO = 120_000;

export default function Ganhos({ pedir }: { pedir: Pedir }) {
  const [r, setR] = useState<RespostaGanhos | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [escondido, setEscondido] = useState(false);
  const [aberto, setAberto] = useState(false);
  const ultimo = useRef(0);
  const aPedir = useRef(false);
  const outraVez = useRef(false);

  const ver = useCallback(async () => {
    if (aPedir.current) {
      outraVez.current = true;
      return;
    }
    aPedir.current = true;
    do {
      outraVez.current = false;
      ultimo.current = Date.now();
      try {
        setR(await pedir<RespostaGanhos>({ action: "crmGanhos" }));
        setFalhou(false);
      } catch (e) {
        if (e instanceof CrmErro && semGanhos(e.motivo)) setEscondido(true);
        else setFalhou(true); // fica o último valor; tenta-se mais tarde
      }
    } while (outraVez.current);
    aPedir.current = false;
  }, [pedir]);

  useEffect(() => {
    if (escondido) return;
    const seForHora = () => {
      if (document.visibilityState === "visible" && Date.now() - ultimo.current >= DE_QUANTO_EM_QUANTO) void ver();
    };
    // o site sabe do pagamento antes do HUB-Central (uns segundos): pede já e outra vez pouco depois
    let depois: ReturnType<typeof setTimeout> | undefined;
    const paga = () => {
      void ver();
      clearTimeout(depois);
      depois = setTimeout(() => void ver(), 20_000);
    };
    seForHora();
    const t = setInterval(seForHora, 10_000);
    document.addEventListener("visibilitychange", seForHora);
    window.addEventListener(EVENTO_VENDA_PAGA, paga);
    return () => {
      clearInterval(t);
      clearTimeout(depois);
      document.removeEventListener("visibilitychange", seForHora);
      window.removeEventListener(EVENTO_VENDA_PAGA, paga);
    };
  }, [ver, escondido]);

  if (escondido) return null;
  if (r && !r.configurado)
    return (
      <Caixa>
        <p data-testid="ganhos-por-configurar" className="font-semibold">
          Comissões por configurar
        </p>
        <p className="text-sm text-[var(--fraco)]">Quando os valores estiverem definidos, os ganhos aparecem aqui.</p>
      </Caixa>
    );
  if (r?.admin) return <Equipa pessoas={r.pessoas || []} />;
  const p = r?.hoje && r.mes ? ({ nome: r.nome || "", hoje: r.hoje, mes: r.mes, porDefinir: r.porDefinir || [] } satisfies GanhosPessoa) : null;
  return (
    <section data-testid="ganhos" aria-label="Os meus ganhos" className={CARTAO}>
      <button
        type="button"
        data-testid="ganhos-abrir"
        aria-expanded={aberto}
        disabled={!p}
        onClick={() => setAberto((a) => !a)}
        className="flex w-full cursor-pointer flex-col gap-3 p-4 text-left disabled:cursor-default"
      >
        <span className="grid w-full grid-cols-2 gap-3">
          <Valor rotulo="Ganho de hoje" valor={p ? ganhoHoje(p) : "–"} testid="ganho-hoje">
            {p ? `${euros(p.hoje.comissoes)} de comissões${p.hoje.premio > 0 ? ` + ${euros(p.hoje.premio)} de prémio` : ""}` : ""}
          </Valor>
          <Valor rotulo="Ganho do mês" valor={p ? ganhoMes(p) : "–"} testid="ganho-mes">
            {p ? textoPasseios(p.mes.meta) : ""}
          </Valor>
        </span>
        <span className="flex w-full items-center justify-between gap-2 text-sm">
          <span data-testid="ganho-premio" className={p && p.hoje.meta.ganho > 0 ? "font-semibold text-[var(--ouro)]" : ""}>
            {p ? textoPremioHoje(p.hoje.meta) : falhou ? "Os ganhos aparecem daqui a pouco." : "A ver os ganhos…"}
          </span>
          <ChevronDown aria-hidden className={`size-5 shrink-0 text-[var(--fraco)] ${aberto ? "rotate-180" : ""}`} />
        </span>
      </button>
      {p && textoPorDefinir(p.porDefinir) && (
        <p data-testid="ganhos-por-definir" className="px-4 pb-4 text-sm text-[var(--fraco)]">
          {textoPorDefinir(p.porDefinir)}
        </p>
      )}
      {p && aberto && (
        <div data-testid="ganhos-lista" className="flex flex-col gap-3 border-t border-[var(--linha)] p-4">
          {p.hoje.lista.length === 0 && <p className="text-sm text-[var(--fraco)]">Ainda não há vendas pagas de hoje.</p>}
          <ul className="flex flex-col gap-3">
            {p.hoje.lista.map((v) => (
              <li key={v.id} className="flex items-baseline justify-between gap-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{v.nome}</span>
                  {/* a comissão «por definir» já se lê à direita */}
                  {textoMotivoMeta(v) && <span className="text-sm text-[var(--fraco)]">{textoMotivoMeta(v)}</span>}
                </span>
                <span className="shrink-0 font-semibold text-[var(--ouro)]">{euros(v.comissao)}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-[var(--fraco)]">Conta quando o cliente paga. O dia é o da venda. A ida e volta conta 2.</p>
        </div>
      )}
    </section>
  );
}

function Caixa({ children }: { children: React.ReactNode }) {
  return (
    <section data-testid="ganhos" aria-label="Os meus ganhos" className={`${CARTAO} flex flex-col gap-1 p-4`}>
      {children}
    </section>
  );
}

function Valor({ rotulo, valor, testid, children }: { rotulo: string; valor: string; testid: string; children: React.ReactNode }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="text-sm text-[var(--fraco)]">{rotulo}</span>
      <span data-testid={testid} className="text-2xl font-bold tracking-tight">
        {valor}
      </span>
      {/* duas linhas reservadas: a altura é a mesma antes e depois de os valores chegarem */}
      <span className="min-h-10 text-sm text-[var(--fraco)]">{children}</span>
    </span>
  );
}

/** O Junior (ADMIN) vê todas as assistentes. */
function Equipa({ pessoas }: { pessoas: GanhosPessoa[] }) {
  return (
    <section data-testid="ganhos" aria-label="Os ganhos das assistentes" className={`${CARTAO} flex flex-col gap-3 p-4`}>
      <h2 className="font-semibold">Ganhos das assistentes</h2>
      {pessoas.length === 0 ? (
        <p className="text-sm text-[var(--fraco)]">Ainda não há assistentes com vendas nem acesso ativo.</p>
      ) : (
        <table data-testid="ganhos-equipa" className="w-full text-left text-sm">
          <thead className="text-[var(--fraco)]">
            <tr>
              <th className="pb-2 font-medium">Nome</th>
              <th className="pb-2 text-right font-medium">Hoje</th>
              <th className="pb-2 text-right font-medium">Faltam</th>
              <th className="pb-2 text-right font-medium">Mês</th>
            </tr>
          </thead>
          <tbody>
            {pessoas.map((p) => (
              <tr key={p.nome} className="border-t border-[var(--linha)]">
                <td className="py-2 pr-2 font-semibold">
                  {p.nome}
                  {textoPorDefinir(p.porDefinir) && <span className="block text-xs font-normal text-[var(--fraco)]">{textoPorDefinir(p.porDefinir)}</span>}
                </td>
                <td className="py-2 text-right">{ganhoHoje(p)}</td>
                <td className="py-2 text-right">{p.hoje.meta.ganho > 0 ? "Ganho" : (p.hoje.meta.faltam ?? "por definir")}</td>
                <td className="py-2 text-right">{ganhoMes(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-sm text-[var(--fraco)]">«Faltam»: trajetos para o prémio do dia. Conta quando o cliente paga.</p>
    </section>
  );
}
