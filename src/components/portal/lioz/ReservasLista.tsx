"use client";
// «Viagens» do portal do hotel (Lioz). O ecrã é o do portal antigo (página /portal + TransferTable, o do «Teste Sistema Validado»):
// números no topo, receita, «Sincronizar», «Exportar CSV», filtros, a tabela e as páginas (pedido do Junior, 18/12).
// Só as reservas deste hotel (hotelReservas). Diferenças combinadas: as cores do estado (lima, índigo, vermelho, rosa-magenta),
// a frase ao passar o rato sobre o nome (ao tocar, no telemóvel), o QR do link, «Enviar outro link» e «Pagou no balcão».
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { getQuickPeriodDates, formatDisplayDate } from "@/lib/transfers";
import {
  type ReservaHotel, type FiltrosReservas, type EstadoFiltro, COR_HOTEL, FILTROS_VAZIOS, TEXTO_A_REGISTAR,
  corDaReserva, filtrarReservas, podeBalcao, podeNovoLink, resumoReservas, rotuloEstado, textoMotivo,
} from "@/lib/hotel/portal";
import { chamarHotel } from "./api";
import LinkQr from "./LinkQr";

function NomeComFrase({ r }: { r: ReservaHotel }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const rato = useRef(false);
  const id = useId();
  const cor = corDaReserva(r);
  const abrir = () => {
    const b = btn.current?.getBoundingClientRect();
    if (b) setPos({ x: Math.max(8, Math.min(b.left, window.innerWidth - 328)), y: b.bottom + 6 });
  };
  const aberta = pos !== null;
  // tocar fora ou deslizar fecha (no telemóvel não há «tirar o rato»)
  useEffect(() => {
    if (!aberta) return;
    const fechar = () => setPos(null);
    const t = setTimeout(() => document.addEventListener("click", fechar), 0);
    window.addEventListener("scroll", fechar, true);
    return () => { clearTimeout(t); document.removeEventListener("click", fechar); window.removeEventListener("scroll", fechar, true); };
  }, [aberta]);
  return (
    <span className="inline-block"
      onPointerEnter={(e) => { if (e.pointerType === "mouse") abrir(); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setPos(null); }}>
      <button ref={btn} type="button" aria-describedby={aberta ? id : undefined} aria-expanded={aberta}
        onPointerDown={(e) => { rato.current = e.pointerType === "mouse"; }}
        // ao tocar (telemóvel) ou com o teclado abre e fecha; com o rato já está aberta
        onClick={(e) => { e.stopPropagation(); if (rato.current) { rato.current = false; abrir(); } else if (aberta) setPos(null); else abrir(); }}
        onBlur={() => setPos(null)}
        className="px-1.5 py-0.5 rounded font-medium text-[13px] text-left cursor-help max-w-[160px] truncate"
        style={{ background: cor.fundo, color: cor.letra }} data-testid="lioz-nome">
        {r.nome}
      </button>
      {pos && (
        <span id={id} role="tooltip" data-testid="lioz-frase"
          className="fixed z-[60] w-[min(320px,80vw)] rounded-lg px-3 py-2 text-sm font-semibold shadow-xl border border-black/20 whitespace-normal"
          style={{ left: pos.x, top: pos.y, background: cor.fundo, color: cor.letra }}>
          {r.frase}
        </span>
      )}
    </span>
  );
}

const csv = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
function exportarCSV(lst: ReservaHotel[]) {
  if (!lst.length) return;
  const cab = ["ID", "Ref", "Cliente", "Sentido", "Pessoas", "Bagagens", "Data", "Hora", "Voo", "Origem", "Destino", "Valor", "Pagamento", "Estado"];
  const linhas = lst.map((r) => [r.id, r.ref || "", r.nome, r.sentido, r.pessoas, r.malas, formatDisplayDate(r.data), r.hora, r.voo || "", r.origem, r.destino,
    r.valor ?? "", r.pagamento === "balcao" ? "Balcão" : "Cartão (link)", rotuloEstado(r).replace(/^\S+\s/, "")].map(csv).join(","));
  const blob = new Blob(["\uFEFF" + cab.join(",") + "\n" + linhas.join("\n") + "\n"], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `transfers_HUB_${new Date().toISOString().split("T")[0]}.csv`;
  a.style.visibility = "hidden";
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
}

const euro = (n: number) => `€${n.toFixed(0)}`;
const selCls = "w-full bg-hub-black-light border border-hub-gold/10 text-white rounded-lg text-sm px-3 py-2 focus:border-hub-gold/40 focus:outline-none transition-colors";
const filtroLbl = "block text-xs text-hub-gold/60 mb-1 font-mono uppercase tracking-wider";
const pagBtn = "px-3 py-1.5 text-xs rounded-lg border border-hub-gold/20 text-hub-gold hover:bg-hub-gold hover:text-black disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-hub-gold transition-colors";

export default function ReservasLista({ reservas, carregando, erro, ultimaSync, onAtualizar, onMudou }: {
  reservas: ReservaHotel[];
  carregando: boolean;
  erro: string;
  ultimaSync: string | null;
  onAtualizar: () => Promise<boolean>;
  onMudou: (r: ReservaHotel) => void;
}) {
  const [qr, setQr] = useState<{ url: string; expiraEm: string; nome: string } | null>(null);
  const [ocupado, setOcupado] = useState("");
  const [aviso, setAviso] = useState<{ id: string; txt: string } | null>(null);
  const [filtros, setFiltros] = useState<FiltrosReservas>(FILTROS_VAZIOS);
  const [periodo, setPeriodo] = useState("");
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(25);
  const [teste, setTeste] = useState("");

  const filtradas = useMemo(() => filtrarReservas(reservas, filtros), [reservas, filtros]);
  const resumo = useMemo(() => resumoReservas(reservas), [reservas]);
  const totalPaginas = Math.max(1, Math.ceil(filtradas.length / porPagina));
  const pag = Math.min(pagina, totalPaginas);
  const visiveis = filtradas.slice((pag - 1) * porPagina, pag * porPagina);
  const comFiltros = !!(filtros.ini || filtros.fim || filtros.estado || filtros.sentido || filtros.cliente);
  const startItem = (pag - 1) * porPagina + 1;
  const endItem = Math.min(pag * porPagina, filtradas.length);

  const filtro = <K extends keyof FiltrosReservas>(k: K, v: FiltrosReservas[K]) => { setFiltros((f) => ({ ...f, [k]: v })); setPagina(1); };
  const aplicarPeriodo = (p: string) => {
    setPeriodo(p);
    const d = p ? getQuickPeriodDates(p) : null;
    setFiltros((f) => ({ ...f, ini: d?.start || "", fim: d?.end || "" }));
    setPagina(1);
  };
  const limparFiltros = () => { setFiltros(FILTROS_VAZIOS); setPeriodo(""); setPagina(1); };
  const testar = async () => { setTeste("A testar…"); setTeste((await onAtualizar()) ? "✓ Ligação OK" : "✗ Sem ligação"); setTimeout(() => setTeste(""), 3000); };

  const balcao = async (r: ReservaHotel) => {
    if (!window.confirm(`Confirmar que ${r.nome} pagou no balcão?\nO link de pagamento deixa de funcionar e a HUB fatura o hotel no fim do mês.`)) return;
    setOcupado(r.id); setAviso(null);
    const x = await chamarHotel("hotelBalcao", { id: r.id });
    setOcupado("");
    if (x.reserva) onMudou(x.reserva);
    if (!x.ok) setAviso({ id: r.id, txt: textoMotivo(x.motivo, x.message) });
  };

  const novoLink = async (r: ReservaHotel) => {
    setOcupado(r.id); setAviso(null);
    const x = await chamarHotel("hotelNovoLink", { id: r.id });
    setOcupado("");
    if (x.reserva) onMudou(x.reserva);
    if (x.ok && x.link) { setQr({ url: x.link.url, expiraEm: x.link.expiraEm, nome: r.nome }); return; }
    if (x.ok) { setAviso({ id: r.id, txt: `O link não saiu (${textoMotivo(x.linkErro)}). Tente outra vez.` }); return; }
    if (x.motivo === "ainda_valido" && x.reserva?.link) { setQr({ url: x.reserva.link, expiraEm: x.reserva.expiraEm, nome: r.nome }); return; }
    setAviso({ id: r.id, txt: textoMotivo(x.motivo, x.message) });
  };

  const kpis = [
    { label: "Total", value: resumo.total, color: "#F0D030" },
    { label: "À espera", value: resumo.espera, color: COR_HOTEL.espera.fundo },
    { label: "Pagos", value: resumo.pagas, color: COR_HOTEL.pago.fundo },
    { label: "Balcão", value: resumo.balcao, color: COR_HOTEL.balcao.fundo },
  ];

  return (
    <div className="w-full py-5 space-y-3 animate-[fadeSlideIn_200ms_ease]">
      {/* Summary + buttons — with side padding */}
      <div className="px-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <div className="grid grid-cols-4 gap-2">
            {kpis.map((item) => (
              <div key={item.label} className="bg-[#1A1A1A] border border-[#2A2A2A] rounded-lg px-3 py-2 text-center hover:border-[#F0D030]/20 transition-all hover:-translate-y-0.5 cursor-default">
                <div className="text-xl font-bold font-mono" style={{ color: item.color }}>{item.value}</div>
                <div className="text-[10px] text-[#888] uppercase tracking-wider font-mono">{item.label}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-[#A0A0A0] bg-[#1A1A1A] rounded-lg px-4 py-2.5 border border-[#2A2A2A]">
          <span>Receita: <span className="text-[#F0D030] font-bold">{euro(resumo.receita)}</span></span>
          <span className="text-[#2A2A2A]">|</span>
          <span>À espera: <span className="font-bold" style={{ color: COR_HOTEL.espera.fundo }}>{euro(resumo.receitaEspera)}</span></span>
          <span className="text-[#2A2A2A]">|</span>
          <span>Pago: <span className="font-bold" style={{ color: COR_HOTEL.pago.fundo }}>{euro(resumo.receitaPaga)}</span></span>
          <span className="text-[#2A2A2A]">|</span>
          <span>Balcão: <span className="font-bold" style={{ color: COR_HOTEL.balcao.fundo }}>{euro(resumo.receitaBalcao)}</span></span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onAtualizar()} disabled={carregando}
            className="h-8 px-3 bg-[#F0D030]/10 text-[#F0D030] text-xs font-bold rounded hover:bg-[#F0D030]/20 transition-colors cursor-pointer disabled:opacity-60">
            {carregando ? "A sincronizar…" : "Sincronizar"}
          </button>
          <button type="button" onClick={() => exportarCSV(filtradas)}
            className="h-8 px-3 bg-[#1A1A1A] border border-[#2A2A2A] text-[#A0A0A0] text-xs rounded hover:text-[#F5F5F5] transition-colors cursor-pointer">
            Exportar CSV
          </button>
        </div>
        {erro && <p role="alert" className="text-sm text-[#FF8A80]">{erro}</p>}
      </div>

      <div className="px-2">
        <div className="space-y-4">
          {/* FILTERS BAR */}
          <div className="rounded-xl border border-hub-gold/10 bg-hub-black-card p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label className={filtroLbl}>Data Inicio</label>
                <input type="date" value={filtros.ini} onChange={(e) => { setPeriodo(""); filtro("ini", e.target.value); }} className={selCls} />
              </div>
              <div>
                <label className={filtroLbl}>Data Fim</label>
                <input type="date" value={filtros.fim} onChange={(e) => { setPeriodo(""); filtro("fim", e.target.value); }} className={selCls} />
              </div>
              <div>
                <label className={filtroLbl}>Periodo Rapido</label>
                <select value={periodo} onChange={(e) => aplicarPeriodo(e.target.value)} className={selCls}>
                  <option value="">Selecionar...</option>
                  <option value="today">Hoje</option>
                  <option value="yesterday">Ontem</option>
                  <option value="thisWeek">Esta Semana</option>
                  <option value="lastWeek">Semana Passada</option>
                  <option value="thisMonth">Este Mes</option>
                  <option value="lastMonth">Mes Passado</option>
                  <option value="last7days">Ultimos 7 Dias</option>
                  <option value="last30days">Ultimos 30 Dias</option>
                </select>
              </div>
              <div>
                <label className={filtroLbl}>Status</label>
                <select value={filtros.estado} onChange={(e) => filtro("estado", e.target.value as EstadoFiltro)} className={selCls}>
                  <option value="">Todos</option>
                  <option value="espera">À espera</option>
                  <option value="urgente">Menos de 12 h</option>
                  <option value="pago">Pago</option>
                  <option value="balcao">Balcão</option>
                </select>
              </div>
              <div>
                <label className={filtroLbl}>Tipo Servico</label>
                <select value={filtros.sentido} onChange={(e) => filtro("sentido", e.target.value as FiltrosReservas["sentido"])} className={selCls}>
                  <option value="">Todos</option>
                  <option value="chegada">Chegada</option>
                  <option value="partida">Partida</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-end">
              <div className="flex-1 min-w-0 w-full">
                <label className={filtroLbl}>Cliente</label>
                <input type="text" value={filtros.cliente} onChange={(e) => filtro("cliente", e.target.value)} placeholder="Pesquisar cliente..."
                  className={`${selCls} placeholder:text-gray-500`} />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setPagina(1)}
                  className="px-4 py-2 bg-hub-gold text-black text-sm font-bold rounded-lg hover:bg-hub-gold/90 transition-colors whitespace-nowrap">
                  {"🔍 Aplicar Filtros"}
                </button>
                <button type="button" onClick={limparFiltros}
                  className="px-4 py-2 bg-hub-black-elevated text-white text-sm font-medium rounded-lg border border-hub-gold/10 hover:border-hub-gold/30 transition-colors whitespace-nowrap">
                  {"🧹 Limpar Filtros"}
                </button>
                <button type="button" onClick={() => onAtualizar()}
                  className="px-4 py-2 bg-hub-gold text-black text-sm font-bold rounded-lg hover:bg-hub-gold/90 transition-colors whitespace-nowrap">
                  {"📥 Carregar Transfers"}
                </button>
                <button type="button" onClick={testar}
                  className="px-4 py-2 bg-hub-black-elevated text-white text-sm font-medium rounded-lg border border-hub-gold/10 hover:border-hub-gold/30 transition-colors whitespace-nowrap">
                  {"🔗 Testar Conexao"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
              {ultimaSync && (
                <span>Ultima sincronizacao: <span className="text-hub-gold/80">{new Date(ultimaSync).toLocaleString("pt-PT")}</span></span>
              )}
              {teste && <span className="text-hub-gold">{teste}</span>}
              {comFiltros && (
                <span className="bg-hub-gold/10 text-hub-gold px-3 py-1 rounded-full">Mostrando {filtradas.length} de {reservas.length} registos</span>
              )}
            </div>
          </div>

          {/* TABLE */}
          <div className="rounded-xl border border-[#2A2A2A] bg-[#111] overflow-hidden">
            <div className="overflow-x-auto" style={{ scrollbarWidth: "thin", scrollbarColor: "#F0D030/30 transparent" }}>
              <table className="w-full text-[13px]" data-testid="lioz-lista">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-[#0A0A0A] text-[#F0D030] uppercase font-mono text-[11px] tracking-wider">
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">ID</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Ref</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Cliente</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Tipo</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Pax</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Bag</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Data</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Hora</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Voo</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Rota</th>
                    <th className="px-2 py-2.5 text-right whitespace-nowrap">Valor</th>
                    <th className="px-2 py-2.5 text-left whitespace-nowrap">Pagamento</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Status</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Acções</th>
                  </tr>
                </thead>
                <tbody>
                  {visiveis.length === 0 ? (
                    <tr>
                      <td colSpan={14} className="px-6 py-16 text-center" data-testid="lioz-vazia">
                        <div className="flex flex-col items-center gap-3 text-gray-500">
                          <span className="text-4xl">📭</span>
                          <p className="text-lg font-medium">{carregando ? "A carregar…" : "Nenhum transfer encontrado"}</p>
                          <p className="text-sm">{comFiltros ? "Ajuste os filtros." : "As reservas novas aparecem aqui."}</p>
                        </div>
                      </td>
                    </tr>
                  ) : visiveis.map((r) => {
                    const cor = corDaReserva(r);
                    const tripColor = r.sentido === "chegada" ? "#D4A847" : "#8B9DAF";
                    const curto = (s: string) => s.replace(/Aeroporto de Lisboa(, 1700-008 Lisboa, Portugal)?/, "Aeroporto");
                    return (
                      <tr key={r.id} data-testid="lioz-reserva" data-id={r.id} data-estado={r.urgente && r.pagamento === "espera" ? "urgente" : r.pagamento}
                        style={{ borderLeft: `3px solid ${cor.fundo}` }}
                        className="border-b border-[#1A1A1A] transition-colors bg-[#111] hover:bg-[#1A1A1A] align-top">
                        <td className="px-2 py-2 text-[#666] font-mono text-xs whitespace-nowrap">{r.id}</td>
                        <td className="px-2 py-2 text-[#888] font-mono text-xs max-w-[80px] truncate">{r.ref || <span className="italic text-[#666]">{TEXTO_A_REGISTAR}</span>}</td>
                        <td className="px-2 py-2"><NomeComFrase r={r} /></td>
                        <td className="px-2 py-2 whitespace-nowrap">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold" style={{ backgroundColor: `${tripColor}30`, color: tripColor }}>
                            {r.sentido === "chegada" ? "Chegada" : "Partida"}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-center text-[#D0D0D0] font-mono">{r.pessoas}</td>
                        <td className="px-2 py-2 text-center text-[#D0D0D0] font-mono">{r.malas}</td>
                        <td className="px-2 py-2 text-[#D0D0D0] whitespace-nowrap font-mono text-xs">{formatDisplayDate(r.data)}</td>
                        <td className="px-2 py-2 text-[#D0D0D0] whitespace-nowrap font-mono">{r.hora || "—"}</td>
                        <td className="px-2 py-2 whitespace-nowrap">
                          {r.voo ? (
                            <a href={`https://www.google.com/search?q=flight+${encodeURIComponent(r.voo)}`} target="_blank" rel="noopener noreferrer"
                              className="text-[#60A5FA] hover:text-[#93C5FD] transition-colors text-xs font-mono" title="Pesquisar voo">{r.voo}</a>
                          ) : <span className="text-[#555] text-xs">—</span>}
                        </td>
                        <td className="px-2 py-2 text-[#A0A0A0] text-xs max-w-[160px]" title={`${r.origem} → ${r.destino}`}>
                          <span className="block truncate">{curto(r.origem)}</span>
                          <span className="text-[#555]">→ </span>
                          <span className="truncate">{curto(r.destino)}</span>
                        </td>
                        <td className="px-2 py-2 text-right text-[#F0D030] font-bold font-mono whitespace-nowrap">{Number(r.valor) > 0 ? euro(Number(r.valor)) : "—"}</td>
                        <td className="px-2 py-2 text-[#A0A0A0] text-xs whitespace-nowrap">{r.pagamento === "balcao" ? "Balcão" : "Cartão (link)"}</td>
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: cor.fundo, color: cor.letra }}>{rotuloEstado(r)}</span>
                        </td>
                        <td className="px-2 py-2 text-center">
                          <div className="flex items-center justify-center gap-1 flex-wrap min-w-[150px]">
                            {r.link && (
                              <button type="button" onClick={() => setQr({ url: r.link, expiraEm: r.expiraEm, nome: r.nome })}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#F5F5F5] text-black cursor-pointer whitespace-nowrap">Mostrar QR</button>
                            )}
                            {podeNovoLink(r) && (
                              <button type="button" disabled={ocupado === r.id} onClick={() => novoLink(r)}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold bg-[#F0D030] text-black cursor-pointer disabled:opacity-60 whitespace-nowrap">
                                {ocupado === r.id ? "A enviar…" : "Enviar outro link"}
                              </button>
                            )}
                            {podeBalcao(r) && (
                              <button type="button" disabled={ocupado === r.id} onClick={() => balcao(r)}
                                className="px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                style={{ background: COR_HOTEL.balcao.fundo, color: COR_HOTEL.balcao.letra }}>
                                Pagou no balcão
                              </button>
                            )}
                            {!r.link && !podeNovoLink(r) && !podeBalcao(r) && <span className="text-[#555] text-xs">—</span>}
                          </div>
                          {aviso?.id === r.id && <p role="alert" className="mt-1 text-xs text-[#FF8A80] text-left">{aviso.txt}</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* PAGINATION */}
          {filtradas.length > 0 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-1">
              <span className="text-sm text-gray-400">
                Mostrando <span className="text-white font-medium">{startItem}</span> a <span className="text-white font-medium">{endItem}</span> de{" "}
                <span className="text-hub-gold font-medium">{filtradas.length}</span> registos
              </span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setPagina(1)} disabled={pag === 1} className={pagBtn} title="Primeira pagina">{"«"}</button>
                <button type="button" onClick={() => setPagina(pag - 1)} disabled={pag === 1} className={pagBtn} title="Pagina anterior">{"‹"}</button>
                <span className="px-4 py-1.5 text-xs text-gray-300 font-mono">
                  Pagina <span className="text-hub-gold font-bold">{pag}</span> de <span className="text-hub-gold font-bold">{totalPaginas}</span>
                </span>
                <button type="button" onClick={() => setPagina(pag + 1)} disabled={pag === totalPaginas} className={pagBtn} title="Proxima pagina">{"›"}</button>
                <button type="button" onClick={() => setPagina(totalPaginas)} disabled={pag === totalPaginas} className={pagBtn} title="Ultima pagina">{"»"}</button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400">Por pagina:</span>
                {[10, 25, 50].map((size) => (
                  <button key={size} type="button" onClick={() => { setPorPagina(size); setPagina(1); }}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${porPagina === size ? "bg-hub-gold text-black border-hub-gold font-bold" : "border-hub-gold/20 text-hub-gold hover:bg-hub-gold hover:text-black"}`}>
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {qr && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/85" onClick={() => setQr(null)} role="dialog" aria-modal="true" aria-label="Link de pagamento">
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xs">
            <LinkQr url={qr.url} expiraEm={qr.expiraEm} nome={qr.nome} />
            <button type="button" onClick={() => setQr(null)} className="block mx-auto mt-3 h-9 px-4 text-sm text-[#F5F5F5] cursor-pointer">Fechar</button>
          </div>
        </div>
      )}
    </div>
  );
}
