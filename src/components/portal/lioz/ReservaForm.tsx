"use client";
// «Novo Transfer» do portal do hotel (Lioz, 18/12). A receção não escreve preços (vêm da tabela do hotel pelo hotelCotar)
// nem escolhe «Pago para»: só «Pagar com cartão (link)» ou «Paga no balcão».
import { useEffect, useMemo, useState } from "react";
import { User, Users, Briefcase, Calendar, Clock, Phone, Plane, MapPin, Navigation, CreditCard, MessageSquare, Building2 } from "lucide-react";
import PhoneInput from "@/components/PhoneInput";
import AddressAutocomplete from "@/components/shared/AddressAutocomplete";
import {
  type FormReserva, type ReservaHotel, type Sentido, MAX_PESSOAS,
  corpoReservar, errosLocais, precoTxt, rotaDoSentido, textoErroCampo, textoMotivo,
} from "@/lib/hotel/portal";
import { chamarHotel } from "./api";
import LinkQr from "./LinkQr";

const hojeIso = (dias = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const vazio = (morada: string): FormReserva => ({
  nome: "", telefone: "", data: hojeIso(1), hora: "", sentido: "chegada", ...rotaDoSentido("chegada", morada),
  pessoas: 1, malas: 1, voo: "", observacoes: "", pagamento: "",
});

type Resultado = { reserva: ReservaHotel; link?: { url: string; expiraEm: string }; linkErro?: string; pedido: "link" | "balcao" };

export default function ReservaForm({ morada, onReservada }: { morada: string; onReservada: (r: ReservaHotel) => void }) {
  const [f, setF] = useState<FormReserva>(() => vazio(morada));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [preco, setPreco] = useState<{ a: boolean; valor: number | null } | null>(null);
  const [feito, setFeito] = useState<Resultado | null>(null);

  const mudar = <K extends keyof FormReserva>(k: K, v: FormReserva[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErros((e) => { if (!e[k as string]) return e; const n = { ...e }; delete n[k as string]; return n; });
  };
  const mudarSentido = (s: Sentido) => {
    setF((x) => ({ ...x, sentido: s, ...rotaDoSentido(s, morada) }));
    setErros((e) => { const n = { ...e }; delete n.sentido; delete n.origem; delete n.destino; delete n.voo; return n; });
  };

  // O preço da tabela do hotel (a receção nunca o escreve)
  useEffect(() => {
    if (!f.data || !(f.pessoas >= 1)) { setPreco(null); return; }
    let vivo = true;
    setPreco((p) => ({ a: true, valor: p?.valor ?? null }));
    const t = setTimeout(async () => {
      const r = await chamarHotel("hotelCotar", { sentido: f.sentido, pessoas: f.pessoas, data: f.data });
      if (!vivo) return;
      setPreco(r.ok ? { a: false, valor: r.valor ?? null } : null);
    }, 350);
    return () => { vivo = false; clearTimeout(t); };
  }, [f.sentido, f.pessoas, f.data]);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enviando) return;
    setAviso("");
    const loc = errosLocais(f);
    if (loc.length) {
      setErros(Object.fromEntries(loc.map((x) => [x.campo, textoErroCampo(x.campo, x.motivo)])));
      setAviso("Corrija os campos assinalados.");
      return;
    }
    setEnviando(true);
    const r = await chamarHotel("hotelReservar", corpoReservar(f));
    setEnviando(false);
    if (!r.ok || !r.reserva) {
      if (r.motivo === "dados" && r.erros?.length) {
        setErros(Object.fromEntries(r.erros.map((x) => [x.campo, textoErroCampo(x.campo, x.motivo)])));
        setAviso("Corrija os campos assinalados.");
      } else setAviso(textoMotivo(r.motivo, r.message));
      return;
    }
    setFeito({ reserva: r.reserva, link: r.link, linkErro: r.linkErro, pedido: f.pagamento === "balcao" ? "balcao" : "link" });
    onReservada(r.reserva);
  };

  const novo = () => { setF(vazio(morada)); setErros({}); setAviso(""); setFeito(null); };

  const chip = (on: boolean) =>
    `px-3 py-1.5 text-sm font-bold rounded-lg transition-all cursor-pointer ${on ? "bg-[#F0D030] text-[#0A0A0A]" : "bg-[#111] border border-[#2A2A2A] text-[#BDBDBD] hover:border-[#F0D030]/40"}`;
  const inp = (campo: string) =>
    `w-full h-11 bg-[#111] border rounded-lg px-4 text-[15px] text-[#F5F5F5] placeholder-[#888] focus:outline-none focus:border-[#F0D030] ${erros[campo] ? "border-[#FF8A80]" : "border-[#2A2A2A]"}`;
  const lbl = "flex items-center gap-1.5 text-[#BDBDBD] text-sm font-semibold mb-1.5 uppercase tracking-wider";
  const ic = "w-4 h-4 text-[#F0D030]";
  const Erro = ({ c }: { c: string }) => (erros[c] ? <p id={`erro-${c}`} role="alert" className="text-[13px] text-[#FF8A80] mt-1">{erros[c]}</p> : null);

  const textoPreco = useMemo(() => {
    if (!preco) return "";
    if (preco.a) return "A ver o preço…";
    return preco.valor === null ? "Preço por confirmar — a HUB confirma; depois carregue «Enviar outro link»." : `Preço: ${precoTxt(preco.valor)}`;
  }, [preco]);

  if (feito) {
    const r = feito.reserva;
    return (
      <div className="max-w-xl mx-auto space-y-4" data-testid="lioz-feito">
        <div className="bg-[#1A1A1A] border border-[#2A2A2A] rounded-xl p-5">
          <p className="text-lg font-bold text-[#F5F5F5]">Reserva registada ✓</p>
          <p className="text-sm text-[#BDBDBD] mt-1 font-mono">{r.id}{r.ref ? ` · ${r.ref}` : ""}</p>
          <p className="text-sm text-[#F5F5F5] mt-2">{r.nome} · {r.data.slice(8, 10)}/{r.data.slice(5, 7)} às {r.hora} · {r.pessoas} pax</p>
          <p className="text-sm text-[#BDBDBD] mt-1">{r.frase}</p>
          {feito.pedido === "balcao" && <p className="text-sm text-[#F5F5F5] mt-3">🏨 Paga no balcão — a HUB fatura o hotel no fim do mês.</p>}
          {feito.pedido === "link" && r.porConfirmar && (
            <p className="text-sm text-[#F5F5F5] mt-3">O preço ainda não está confirmado. A HUB já foi avisada; quando o preço chegar, abra «Reservas» e carregue «Enviar outro link».</p>
          )}
          {feito.pedido === "link" && !r.porConfirmar && !feito.link && (
            <p className="text-sm text-[#FF8A80] mt-3" role="alert">
              O link de pagamento não saiu ({textoMotivo(feito.linkErro)}). Abra «Reservas» e carregue «Enviar outro link».
            </p>
          )}
        </div>
        {feito.link && <LinkQr url={feito.link.url} expiraEm={feito.link.expiraEm} nome={r.nome} />}
        <button type="button" onClick={novo} className="w-full h-12 bg-[#F0D030] text-[#0A0A0A] font-bold rounded-lg uppercase tracking-wider cursor-pointer">
          Nova reserva
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} noValidate data-testid="lioz-form">
      <h2 className="text-lg font-bold text-[#F5F5F5] mb-4">Novo Transfer</h2>
      <div className="bg-[#1A1A1A] rounded-xl border border-[#2A2A2A] p-4 md:p-6 space-y-4">
        <div>
          <span className={lbl}><Navigation className={ic} /> Serviço</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chegada ou partida">
            <button type="button" aria-pressed={f.sentido === "chegada"} onClick={() => mudarSentido("chegada")} className={chip(f.sentido === "chegada")}>Chegada (aeroporto → hotel)</button>
            <button type="button" aria-pressed={f.sentido === "partida"} onClick={() => mudarSentido("partida")} className={chip(f.sentido === "partida")}>Partida (hotel → aeroporto)</button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="lioz-nome" className={lbl}><User className={ic} /> Nome do hóspede <span className="text-[#FF8A80]">*</span></label>
            <input id="lioz-nome" type="text" value={f.nome} onChange={(e) => mudar("nome", e.target.value)} className={inp("nome")} placeholder="Nome e apelido" autoComplete="off" aria-invalid={!!erros.nome || undefined} aria-describedby={erros.nome ? "erro-nome" : undefined} />
            <Erro c="nome" />
          </div>
          <div>
            <label htmlFor="lioz-tel" className={lbl}><Phone className={ic} /> Telefone (WhatsApp) <span className="text-[#FF8A80]">*</span></label>
            <PhoneInput id="lioz-tel" value={f.telefone} onChange={(v) => mudar("telefone", v)} placeholder="+44 7700 900123" invalido={!!erros.telefone} descritoPor={erros.telefone ? "erro-telefone" : undefined} />
            <Erro c="telefone" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="lioz-data" className={lbl}><Calendar className={ic} /> Data <span className="text-[#FF8A80]">*</span></label>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => mudar("data", hojeIso(0))} className={chip(f.data === hojeIso(0))}>Hoje</button>
              <button type="button" onClick={() => mudar("data", hojeIso(1))} className={chip(f.data === hojeIso(1))}>Amanhã</button>
              <input id="lioz-data" type="date" value={f.data} min={hojeIso(0)} onChange={(e) => mudar("data", e.target.value)} className={`${inp("data")} max-w-[180px]`} aria-invalid={!!erros.data || undefined} />
            </div>
            <Erro c="data" />
          </div>
          <div>
            <label htmlFor="lioz-hora" className={lbl}><Clock className={ic} /> {f.sentido === "chegada" ? "Hora de chegada do voo" : "Hora de recolha no hotel"} <span className="text-[#FF8A80]">*</span></label>
            <input id="lioz-hora" type="time" value={f.hora} onChange={(e) => mudar("hora", e.target.value)} className={`${inp("hora")} max-w-[160px]`} aria-invalid={!!erros.hora || undefined} />
            <Erro c="hora" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <span className={lbl}><Users className={ic} /> Pessoas <span className="text-[#FF8A80]">*</span></span>
            <div className="flex flex-wrap items-center gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <button key={n} type="button" aria-pressed={f.pessoas === n} onClick={() => mudar("pessoas", n)} className={chip(f.pessoas === n)}>{n}</button>
              ))}
              <input type="number" aria-label="Pessoas (mais de 8)" min={1} max={MAX_PESSOAS} value={f.pessoas} onChange={(e) => mudar("pessoas", Math.floor(Number(e.target.value) || 0))} className={`${inp("pessoas")} max-w-[80px] h-9`} />
            </div>
            <Erro c="pessoas" />
          </div>
          <div>
            <span className={lbl}><Briefcase className={ic} /> Malas <span className="text-[#FF8A80]">*</span></span>
            <div className="flex flex-wrap items-center gap-1">
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <button key={n} type="button" aria-pressed={f.malas === n} onClick={() => mudar("malas", n)} className={chip(f.malas === n)}>{n}</button>
              ))}
              <input type="number" aria-label="Malas (mais de 6)" min={0} max={30} value={f.malas} onChange={(e) => mudar("malas", Math.floor(Number(e.target.value) || 0))} className={`${inp("malas")} max-w-[80px] h-9`} />
            </div>
            <Erro c="malas" />
          </div>
        </div>

        <div>
          <label htmlFor="lioz-voo" className={lbl}><Plane className={ic} /> Voo {f.sentido === "chegada" && <span className="text-[#FF8A80]">*</span>}</label>
          <input id="lioz-voo" type="text" value={f.voo} onChange={(e) => mudar("voo", e.target.value)} className={`${inp("voo")} md:max-w-[240px]`} placeholder="TP1234" autoComplete="off" aria-invalid={!!erros.voo || undefined} />
          <Erro c="voo" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <span className={lbl}><MapPin className={ic} /> Origem <span className="text-[#FF8A80]">*</span></span>
            <AddressAutocomplete value={f.origem} onChange={(v) => mudar("origem", v)} placeholder="Pesquisar endereço..." required />
            <Erro c="origem" />
          </div>
          <div>
            <span className={lbl}><Building2 className={ic} /> Destino <span className="text-[#FF8A80]">*</span></span>
            <AddressAutocomplete value={f.destino} onChange={(v) => mudar("destino", v)} placeholder="Pesquisar endereço..." required />
            <Erro c="destino" />
          </div>
        </div>

        <div>
          <span className={lbl}><CreditCard className={ic} /> Pagamento <span className="text-[#FF8A80]">*</span></span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Como se paga">
            <button type="button" role="radio" aria-checked={f.pagamento === "link"} onClick={() => mudar("pagamento", "link")}
              className={`h-14 rounded-lg text-base font-bold cursor-pointer border ${f.pagamento === "link" ? "bg-[#F0D030] text-[#0A0A0A] border-[#F0D030]" : "bg-[#111] text-[#F5F5F5] border-[#2A2A2A] hover:border-[#F0D030]/40"}`}>
              💳 Pagar com cartão (link)
            </button>
            <button type="button" role="radio" aria-checked={f.pagamento === "balcao"} onClick={() => mudar("pagamento", "balcao")}
              className={`h-14 rounded-lg text-base font-bold cursor-pointer border ${f.pagamento === "balcao" ? "bg-[#F0D030] text-[#0A0A0A] border-[#F0D030]" : "bg-[#111] text-[#F5F5F5] border-[#2A2A2A] hover:border-[#F0D030]/40"}`}>
              🏨 Paga no balcão
            </button>
          </div>
          <Erro c="pagamento" />
          {textoPreco && <p className="text-sm text-[#F5F5F5] mt-2" data-testid="lioz-preco">{textoPreco}</p>}
          {f.pagamento === "link" && <p className="text-[13px] text-[#BDBDBD] mt-1">O link aparece no ecrã (QR) e a HUB envia-o ao hóspede por WhatsApp. Vale 24 horas.</p>}
          {f.pagamento === "balcao" && <p className="text-[13px] text-[#BDBDBD] mt-1">O hotel cobra o hóspede; a HUB fatura o hotel no fim do mês.</p>}
        </div>

        <div>
          <label htmlFor="lioz-obs" className={lbl}><MessageSquare className={ic} /> Observações</label>
          <textarea id="lioz-obs" value={f.observacoes} onChange={(e) => mudar("observacoes", e.target.value)} maxLength={300}
            className="w-full min-h-[60px] bg-[#111] border border-[#2A2A2A] rounded-lg px-4 py-3 text-[15px] text-[#F5F5F5] placeholder-[#888] focus:outline-none focus:border-[#F0D030] resize-y" placeholder="Cadeira de criança, bagagem extra..." rows={2} />
        </div>
      </div>

      {aviso && <p role="alert" className="text-sm text-[#FF8A80] mt-3" data-testid="lioz-aviso">{aviso}</p>}
      <button type="submit" disabled={enviando}
        className="mt-4 w-full h-12 bg-[#F0D030] text-[#0A0A0A] font-bold text-base rounded-lg disabled:opacity-60 cursor-pointer uppercase tracking-wider">
        {enviando ? "A registar…" : "Registar reserva"}
      </button>
    </form>
  );
}
