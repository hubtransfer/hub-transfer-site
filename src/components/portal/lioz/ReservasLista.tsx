"use client";
// «Reservas» do portal do hotel (Lioz, 18/12): só as reservas deste hotel (hotelReservas), com a cor do estado,
// a frase ao passar o rato sobre o nome (ao tocar, no telemóvel), o QR do link, «Pagou no balcão» e «Enviar outro link».
import { useEffect, useId, useRef, useState } from "react";
import { type ReservaHotel, corDaReserva, diaCurto, podeBalcao, podeNovoLink, precoTxt, rotuloEstado, textoMotivo } from "@/lib/hotel/portal";
import { chamarHotel } from "./api";
import LinkQr from "./LinkQr";

function NomeComFrase({ r }: { r: ReservaHotel }) {
  const [aberta, setAberta] = useState(false);
  const rato = useRef(false);
  const id = useId();
  const cor = corDaReserva(r);
  // tocar fora fecha (no telemóvel não há «tirar o rato»)
  useEffect(() => {
    if (!aberta) return;
    const fechar = () => setAberta(false);
    const t = setTimeout(() => document.addEventListener("click", fechar), 0);
    return () => { clearTimeout(t); document.removeEventListener("click", fechar); };
  }, [aberta]);
  return (
    <span className="relative inline-block"
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setAberta(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setAberta(false); }}>
      <button type="button" aria-describedby={aberta ? id : undefined} aria-expanded={aberta}
        onPointerDown={(e) => { rato.current = e.pointerType === "mouse"; }}
        // ao tocar (telemóvel) ou com o teclado abre e fecha; com o rato já está aberta
        onClick={(e) => { e.stopPropagation(); if (rato.current) { rato.current = false; setAberta(true); } else setAberta((a) => !a); }}
        onBlur={() => setAberta(false)}
        className="px-2.5 py-1 rounded-md font-bold text-[15px] text-left cursor-help"
        style={{ background: cor.fundo, color: cor.letra }} data-testid="lioz-nome">
        {r.nome}
      </button>
      {aberta && (
        <span id={id} role="tooltip" data-testid="lioz-frase"
          className="absolute left-0 top-full mt-1.5 z-30 w-[min(320px,80vw)] rounded-lg px-3 py-2 text-sm font-semibold shadow-xl border border-black/20"
          style={{ background: cor.fundo, color: cor.letra }}>
          {r.frase}
        </span>
      )}
    </span>
  );
}

export default function ReservasLista({ reservas, carregando, erro, onAtualizar, onMudou }: {
  reservas: ReservaHotel[];
  carregando: boolean;
  erro: string;
  onAtualizar: () => void;
  onMudou: (r: ReservaHotel) => void;
}) {
  const [qr, setQr] = useState<{ url: string; expiraEm: string; nome: string } | null>(null);
  const [ocupado, setOcupado] = useState("");
  const [aviso, setAviso] = useState<{ id: string; txt: string } | null>(null);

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

  return (
    <div className="max-w-[960px] mx-auto px-4 py-5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-bold text-[#F5F5F5] mr-auto">Reservas do hotel</h2>
        <button type="button" onClick={onAtualizar} disabled={carregando}
          className="h-9 px-4 bg-[#F0D030]/15 text-[#F0D030] text-sm font-bold rounded-lg cursor-pointer disabled:opacity-60">
          {carregando ? "A atualizar…" : "Atualizar"}
        </button>
      </div>
      <div className="flex flex-wrap gap-2 text-[13px]" aria-label="Legenda das cores">
        {(["pago", "espera", "urgente", "balcao"] as const).map((k) => {
          const c = corDaReserva({ pagamento: k === "urgente" ? "espera" : k, urgente: k === "urgente" });
          return (
            <span key={k} className="px-2 py-0.5 rounded font-semibold" style={{ background: c.fundo, color: c.letra }}>
              {rotuloEstado({ pagamento: k === "urgente" ? "espera" : k, urgente: k === "urgente" })}
            </span>
          );
        })}
      </div>

      {erro && <p role="alert" className="text-sm text-[#FF8A80]">{erro}</p>}
      {!carregando && !erro && reservas.length === 0 && (
        <p className="text-sm text-[#BDBDBD] bg-[#1A1A1A] border border-[#2A2A2A] rounded-lg p-4" data-testid="lioz-vazia">
          Ainda não há reservas. As reservas novas aparecem aqui.
        </p>
      )}

      <ul className="space-y-2" data-testid="lioz-lista">
        {reservas.map((r) => {
          const cor = corDaReserva(r);
          return (
            <li key={r.id} data-testid="lioz-reserva" data-id={r.id} data-estado={r.urgente ? "urgente" : r.pagamento}
              className="bg-[#1A1A1A] border border-[#2A2A2A] rounded-lg p-3 md:p-4" style={{ borderLeft: `6px solid ${cor.fundo}` }}>
              <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <NomeComFrase r={r} />
                <span className="text-[13px] font-semibold px-2 py-0.5 rounded" style={{ background: cor.fundo, color: cor.letra }}>{rotuloEstado(r)}</span>
                <span className="ml-auto text-sm font-mono text-[#F5F5F5]">{diaCurto(r.data)} · {r.hora}</span>
              </div>
              <div className="mt-2 text-sm text-[#BDBDBD] space-y-0.5">
                <p>
                  <span className={`font-bold ${r.sentido === "chegada" ? "text-[#A5D6A7]" : "text-[#90CAF9]"}`}>{r.sentido === "chegada" ? "CHEGADA" : "PARTIDA"}</span>
                  {" · "}{r.origem} → {r.destino}
                </p>
                <p className="font-mono">
                  {r.pessoas} pax · {r.malas} malas{r.voo ? ` · ✈ ${r.voo}` : ""} · {precoTxt(r.valor)}
                  {r.ref ? ` · ${r.ref}` : ""} · {r.id}
                </p>
              </div>
              {(r.link || podeBalcao(r) || podeNovoLink(r)) && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {r.link && (
                    <button type="button" onClick={() => setQr({ url: r.link, expiraEm: r.expiraEm, nome: r.nome })}
                      className="h-9 px-3 rounded-lg bg-[#F5F5F5] text-black text-sm font-bold cursor-pointer">Mostrar QR</button>
                  )}
                  {podeNovoLink(r) && (
                    <button type="button" disabled={ocupado === r.id} onClick={() => novoLink(r)}
                      className="h-9 px-3 rounded-lg bg-[#F0D030] text-black text-sm font-bold cursor-pointer disabled:opacity-60">
                      {ocupado === r.id ? "A enviar…" : "Enviar outro link"}
                    </button>
                  )}
                  {podeBalcao(r) && (
                    <button type="button" disabled={ocupado === r.id} onClick={() => balcao(r)}
                      className="h-9 px-3 rounded-lg text-sm font-bold cursor-pointer disabled:opacity-60 border"
                      style={{ background: "#F08BD6", color: "#000000", borderColor: "#F08BD6" }}>
                      Pagou no balcão
                    </button>
                  )}
                </div>
              )}
              {aviso?.id === r.id && <p role="alert" className="mt-2 text-sm text-[#FF8A80]">{aviso.txt}</p>}
            </li>
          );
        })}
      </ul>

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
