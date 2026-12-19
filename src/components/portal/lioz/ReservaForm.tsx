"use client";
// «Novo Transfer» do portal do hotel (Lioz). O ecrã é o do portal antigo (TransferForm, o do «Teste Sistema Validado»):
// a mesma ordem, os mesmos botões, as mesmas cores (pedido do Junior, 18/12). Só muda o pagamento:
// «Pagar com cartão (link)» ou «Paga no balcão», o preço vem da tabela do hotel (hotelCotar, só para ler) e não há «Pago para».
// Chegada/partida sai da origem e do destino (o aeroporto num dos lados).
import { useEffect, useMemo, useState } from "react";
import {
  User, FileText, Car, Users, Briefcase, Calendar, Clock,
  Phone, Plane, MapPin, Navigation, DollarSign, CreditCard, MessageSquare,
} from "lucide-react";
import PhoneInput from "@/components/PhoneInput";
import AddressAutocomplete from "@/components/shared/AddressAutocomplete";
import {
  type FormReserva, type ReservaHotel, MAX_PESSOAS, MAX_MALAS,
  TEXTO_A_REGISTAR, TEXTO_REPETIDA, TEXTO_TALVEZ_REGISTADA,
  corpoReservar, errosLocais, novaChave, precoTxt, sentidoDaRota, textoErroCampo, textoMotivo,
} from "@/lib/hotel/portal";
import { chamarHotel } from "./api";
import LinkQr from "./LinkQr";

/** O mesmo texto do botão «Aeroporto» do portal antigo. */
const AEROPORTO = "Aeroporto de Lisboa, 1700-008 Lisboa, Portugal";
const TIME_SLOTS = [
  "06:00","07:00","08:00","09:00","10:00","11:00",
  "12:00","13:00","14:00","15:00","16:00","17:00",
  "18:00","19:00","20:00","21:00","22:00","23:00",
];
const QUICK_OBS = [
  { label: "Bagagem Extra", value: "Bagagem Extra", icon: Briefcase },
  { label: "Urgente", value: "Urgente", icon: Clock },
  { label: "VIP", value: "VIP", icon: User },
  { label: "Com Criança", value: "Com Crianca", icon: Users },
];

const diaIso = (dias = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

type Campos = Omit<FormReserva, "sentido">;
const VAZIO: Campos = {
  nome: "", referencia: "", telefone: "", data: "", hora: "", origem: "", destino: "",
  pessoas: 1, malas: 1, voo: "", observacoes: "", pagamento: "",
};

type Resultado = { reserva: ReservaHotel; link?: { url: string; expiraEm: string }; linkErro?: string; repetida: boolean };

export default function ReservaForm({ morada, onReservada }: { morada: string; onReservada: (r: ReservaHotel) => void }) {
  const [c, setC] = useState<Campos>(VAZIO);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [preco, setPreco] = useState<{ a: boolean; valor: number | null } | null>(null);
  const [feito, setFeito] = useState<Resultado | null>(null);
  // A mesma chave em todas as tentativas deste formulário: o backend devolve a reserva que já existe em vez de criar outra
  const [chave, setChave] = useState(novaChave);

  const sentido = sentidoDaRota(c.origem, c.destino);
  const f: FormReserva = useMemo(() => ({ ...c, sentido }), [c, sentido]);

  const mudar = <K extends keyof Campos>(k: K, v: Campos[K]) => {
    setC((x) => ({ ...x, [k]: v }));
    setErros((e) => {
      const tira = k === "origem" || k === "destino" ? [k, "sentido", "voo"] : [k as string];
      if (!tira.some((t) => e[t])) return e;
      const n = { ...e };
      tira.forEach((t) => delete n[t]);
      return n;
    });
  };

  // O preço da tabela do hotel (a receção nunca o escreve)
  useEffect(() => {
    if (!sentido || !c.data || !(c.pessoas >= 1)) { setPreco(null); return; }
    let vivo = true;
    setPreco((p) => ({ a: true, valor: p?.valor ?? null }));
    const t = setTimeout(async () => {
      const r = await chamarHotel("hotelCotar", { sentido, pessoas: c.pessoas, data: c.data });
      if (!vivo) return;
      setPreco(r.ok ? { a: false, valor: r.valor ?? null } : null);
    }, 350);
    return () => { vivo = false; clearTimeout(t); };
  }, [sentido, c.pessoas, c.data]);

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
    const r = await chamarHotel("hotelReservar", corpoReservar(f, chave));
    setEnviando(false);
    if (!r.ok || !r.reserva) {
      if (r.motivo === "dados" && r.erros?.length) {
        setErros(Object.fromEntries(r.erros.map((x) => [x.campo, textoErroCampo(x.campo, x.motivo)])));
        setAviso("Corrija os campos assinalados.");
      } else if (r.motivo === "tempo" || r.motivo === "rede") setAviso(TEXTO_TALVEZ_REGISTADA);
      else setAviso(textoMotivo(r.motivo, r.message));
      return;
    }
    // repetida com o link ainda válido: vem sem bilhete, o link já vem na reserva
    const link = r.link || (r.reserva.link ? { url: r.reserva.link, expiraEm: r.reserva.expiraEm } : undefined);
    setFeito({ reserva: r.reserva, link, linkErro: r.linkErro, repetida: r.repetida === true });
    onReservada(r.reserva);
  };

  const limpar = () => { setC(VAZIO); setErros({}); setAviso(""); setFeito(null); setPreco(null); setChave(novaChave()); };

  const handlePeopleSelect = (n: number) => {
    if (n === 8) { const v = window.prompt("Quantas pessoas?", "8"); if (v) { const p = parseInt(v); if (!isNaN(p) && p > 0) mudar("pessoas", Math.min(p, MAX_PESSOAS)); } return; }
    mudar("pessoas", n);
  };
  const handleBaggageSelect = (n: number) => {
    if (n === 6) { const v = window.prompt("Quantas bagagens?", "6"); if (v) { const p = parseInt(v); if (!isNaN(p) && p >= 0) mudar("malas", Math.min(p, MAX_MALAS)); } return; }
    mudar("malas", n);
  };
  const toggleObs = (value: string) => {
    const o = c.observacoes;
    if (o.includes(value)) mudar("observacoes", o.replace(value, "").replace(/,\s*,/g, ",").replace(/^,\s*|,\s*$/g, "").trim());
    else mudar("observacoes", o ? `${o}, ${value}` : value);
  };

  // Os estilos do portal antigo (TransferForm)
  const chip = (active: boolean) =>
    `px-3 py-1.5 text-sm font-bold rounded-full transition-all cursor-pointer hover:scale-[1.03] ${
      active ? "bg-[#F0D030] text-[#0A0A0A] shadow-[0_0_8px_rgba(240,208,48,0.2)]" : "bg-[#111] border border-[#2A2A2A] text-[#888] hover:border-[#F0D030]/30 hover:text-[#A0A0A0]"
    }`;
  const chipLg = (active: boolean) =>
    `px-4 py-2 text-sm font-bold rounded-lg transition-all cursor-pointer hover:scale-[1.02] ${
      active ? "bg-[#F0D030] text-[#0A0A0A] shadow-[0_0_8px_rgba(240,208,48,0.2)]" : "bg-[#111] border border-[#2A2A2A] text-[#888] hover:border-[#F0D030]/30"
    }`;
  const inpBase = "w-full h-11 bg-[#111] border rounded-lg px-4 text-[15px] text-[#F5F5F5] placeholder-[#555] focus:outline-none focus:border-[#F0D030] focus:shadow-[0_0_0_2px_rgba(240,208,48,0.1)] transition-all";
  const inp = (campo: string) => `${inpBase} ${erros[campo] ? "border-[#FF8A80]" : "border-[#2A2A2A]"}`;
  const lbl = "flex items-center gap-1.5 text-[#A0A0A0] text-sm font-semibold mb-1.5 uppercase tracking-wider";
  const iconCls = "w-4 h-4 text-[#F0D030]";
  const req = <span className="text-[#C06060]">*</span>;
  const Erro = ({ c: k }: { c: string }) => (erros[k] ? <p id={`erro-${k}`} role="alert" className="text-[13px] text-[#FF8A80] mt-1">{erros[k]}</p> : null);

  const textoPreco = useMemo(() => {
    if (!preco) return "";
    if (preco.a) return "A ver o preço…";
    return preco.valor === null ? "Preço por confirmar" : precoTxt(preco.valor);
  }, [preco]);

  if (feito) {
    const r = feito.reserva;
    return (
      <div className="max-w-xl mx-auto space-y-4" data-testid="lioz-feito">
        <div className="bg-[#1A1A1A] border border-[#2A2A2A] rounded-xl p-5">
          <p className="text-lg font-bold text-[#F5F5F5]">Transfer registado ✓</p>
          {feito.repetida && <p className="text-sm text-[#F0D030] font-semibold mt-1" data-testid="lioz-repetida">{TEXTO_REPETIDA}</p>}
          <p className="text-sm text-[#A0A0A0] mt-1 font-mono" data-testid="lioz-feito-ref">{r.id} · {r.ref || TEXTO_A_REGISTAR}</p>
          <p className="text-sm text-[#F5F5F5] mt-2">{r.nome} · {r.data.slice(8, 10)}/{r.data.slice(5, 7)} às {r.hora} · {r.pessoas} pax</p>
          <p className="text-sm text-[#A0A0A0] mt-1">{r.frase}</p>
          {r.pagamento === "balcao" && <p className="text-sm text-[#F5F5F5] mt-3">🏨 Paga no balcão — a HUB fatura o hotel no fim do mês.</p>}
          {r.pagamento === "espera" && r.porConfirmar && (
            <p className="text-sm text-[#F5F5F5] mt-3">O preço ainda não está confirmado. A HUB já foi avisada; quando o preço chegar, abra «Viagens» e carregue «Outro link».</p>
          )}
          {r.pagamento === "espera" && !r.porConfirmar && !feito.link && (
            <p className="text-sm text-[#FF8A80] mt-3" role="alert">
              O link de pagamento não saiu ({textoMotivo(feito.linkErro)}). Abra «Viagens» e carregue «Outro link».
            </p>
          )}
        </div>
        {feito.link && <LinkQr url={feito.link.url} expiraEm={feito.link.expiraEm} nome={r.nome} />}
        <button type="button" onClick={limpar} data-testid="lioz-novo"
          className="w-full h-12 bg-[#F0D030] text-[#0A0A0A] font-bold text-base rounded-lg hover:bg-[#D4B828] transition-all cursor-pointer uppercase tracking-wider">
          Novo Transfer
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} noValidate data-testid="lioz-form">
      <h2 className="text-lg font-bold text-[#F5F5F5] mb-4">Novo Transfer</h2>

      <div className="bg-[#1A1A1A] rounded-xl border border-[#2A2A2A] p-4 md:p-6 space-y-4">
        {/* L1: Nome + Referência */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="lioz-nome" className={lbl}><User className={iconCls} /> Nome do Cliente {req}</label>
            <input id="lioz-nome" type="text" value={c.nome} onChange={(e) => mudar("nome", e.target.value)} className={inp("nome")} placeholder="Nome completo" autoComplete="off"
              aria-invalid={!!erros.nome || undefined} aria-describedby={erros.nome ? "erro-nome" : undefined} />
            <Erro c="nome" />
          </div>
          <div>
            <label htmlFor="lioz-ref" className={lbl}><FileText className={iconCls} /> Referência</label>
            <input id="lioz-ref" type="text" value={c.referencia} onChange={(e) => mudar("referencia", e.target.value)} className={inp("referencia")} placeholder="Booking.com, Expedia..." maxLength={60} autoComplete="off" />
          </div>
        </div>

        {/* L2: Tipo de Serviço + Bagagens */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <span className={lbl}><Car className={iconCls} /> Tipo de Serviço</span>
            <div className="flex flex-wrap gap-1.5">
              <button type="button" className={chipLg(true)} aria-pressed="true">Transfer</button>
              {["Tour Regular", "Private Tour"].map((t) => (
                <button key={t} type="button" disabled title="Tours: peça à HUB" className={`${chipLg(false)} opacity-40 cursor-not-allowed hover:scale-100`}>{t}</button>
              ))}
            </div>
          </div>
          <div>
            <span className={lbl}><Briefcase className={iconCls} /> Bagagens</span>
            <div className="flex flex-wrap gap-1">
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <button key={n} type="button" aria-label={n === 6 ? "6 ou mais bagagens" : `${n} bagagens`} onClick={() => handleBaggageSelect(n)}
                  className={chip(n < 6 ? c.malas === n : c.malas >= 6)}>{n === 6 ? (c.malas >= 6 ? `${c.malas}` : "6+") : n}</button>
              ))}
            </div>
            <Erro c="malas" />
          </div>
        </div>

        {/* L3: Pessoas + Data */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <span className={lbl}><Users className={iconCls} /> Pessoas {req}</span>
            <div className="flex flex-wrap gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <button key={n} type="button" aria-label={n === 8 ? "8 ou mais pessoas" : `${n} pessoas`} onClick={() => handlePeopleSelect(n)}
                  className={chip(n < 8 ? c.pessoas === n : c.pessoas >= 8)}>{n === 8 ? (c.pessoas >= 8 ? `${c.pessoas}` : "8+") : n}</button>
              ))}
            </div>
            <Erro c="pessoas" />
          </div>
          <div>
            <label htmlFor="lioz-data" className={lbl}><Calendar className={iconCls} /> Data {req}</label>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => mudar("data", diaIso(0))} className={chip(c.data === diaIso(0))}>Hoje</button>
              <button type="button" onClick={() => mudar("data", diaIso(1))} className={chip(c.data === diaIso(1))}>Amanhã</button>
              <input id="lioz-data" type="date" value={c.data} min={diaIso(0)} onChange={(e) => mudar("data", e.target.value)} className={`${inp("data")} max-w-[180px]`} aria-invalid={!!erros.data || undefined} />
            </div>
            <Erro c="data" />
          </div>
        </div>

        {/* L4: Hora Pick-up (full width) */}
        <div>
          <label htmlFor="lioz-hora" className={lbl}><Clock className={iconCls} /> Hora Pick-up {req}</label>
          <div className="flex items-center gap-3">
            <div className="flex flex-wrap gap-1 flex-1">
              {TIME_SLOTS.map((time) => (
                <button key={time} type="button" onClick={() => mudar("hora", time)}
                  className={`px-3 py-1.5 text-sm font-mono font-bold rounded-lg transition-all cursor-pointer ${
                    c.hora === time ? "bg-[#F0D030] text-[#0A0A0A]" : "bg-[#0A0A0A] text-[#555] hover:text-[#A0A0A0] hover:bg-[#1A1A1A]"
                  }`}>{time}</button>
              ))}
            </div>
            <input id="lioz-hora" type="time" value={c.hora} onChange={(e) => mudar("hora", e.target.value)} className={`${inp("hora")} max-w-[130px]`} aria-invalid={!!erros.hora || undefined} />
          </div>
          <Erro c="hora" />
        </div>

        {/* Contacto + Voo */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="lioz-tel" className={lbl}><Phone className={iconCls} /> Contacto {req}</label>
            <PhoneInput id="lioz-tel" value={c.telefone} onChange={(v) => mudar("telefone", v)} defaultCountry="PT" invalido={!!erros.telefone} descritoPor={erros.telefone ? "erro-telefone" : undefined} />
            <Erro c="telefone" />
          </div>
          <div>
            <label htmlFor="lioz-voo" className={lbl}><Plane className={iconCls} /> Número do Voo {sentido === "chegada" && req}</label>
            <input id="lioz-voo" type="text" value={c.voo} onChange={(e) => mudar("voo", e.target.value)} className={inp("voo")} placeholder="TP1234" autoComplete="off" aria-invalid={!!erros.voo || undefined} />
            <Erro c="voo" />
          </div>
        </div>

        {/* Origem + Destino (o aeroporto num dos lados diz se é chegada ou partida) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <span className={lbl}><MapPin className={iconCls} /> Origem {req}</span>
            <div className="flex gap-1 mb-1.5" data-testid="lioz-origem-rapida">
              <button type="button" onClick={() => mudar("origem", AEROPORTO)} className={chip(c.origem.includes("Aeroporto"))}>Aeroporto</button>
              <button type="button" onClick={() => mudar("origem", morada)} className={chip(!!morada && c.origem === morada)}>Hotel</button>
            </div>
            <AddressAutocomplete value={c.origem} onChange={(v) => mudar("origem", v)} placeholder="Pesquisar endereço..." required />
            <Erro c="origem" />
            <Erro c="sentido" />
          </div>
          <div>
            <span className={lbl}><Navigation className={iconCls} /> Destino {req}</span>
            <div className="flex gap-1 mb-1.5" data-testid="lioz-destino-rapida">
              <button type="button" onClick={() => mudar("destino", morada)} className={chip(!!morada && c.destino === morada)}>Hotel</button>
              <button type="button" onClick={() => mudar("destino", AEROPORTO)} className={chip(c.destino.includes("Aeroporto"))}>Aeroporto</button>
            </div>
            <AddressAutocomplete value={c.destino} onChange={(v) => mudar("destino", v)} placeholder="Pesquisar endereço..." required />
            <Erro c="destino" />
          </div>
        </div>

        {/* Valor (da tabela do hotel, só para ler) + Pagamento */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <span className={lbl}><DollarSign className={iconCls} /> Valor €</span>
            <div className={`${inpBase} border-[#2A2A2A] flex items-center font-mono ${textoPreco ? "text-[#F0D030] font-bold" : "text-[#555]"}`} data-testid="lioz-preco" aria-live="polite">
              {textoPreco || "Tabela do hotel"}
            </div>
          </div>
          <div>
            <span className={lbl}><CreditCard className={iconCls} /> Pagamento {req}</span>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Como se paga">
              <button type="button" role="radio" aria-checked={c.pagamento === "link"} onClick={() => mudar("pagamento", "link")} className={chipLg(c.pagamento === "link")}>Pagar com cartão (link)</button>
              <button type="button" role="radio" aria-checked={c.pagamento === "balcao"} onClick={() => mudar("pagamento", "balcao")} className={chipLg(c.pagamento === "balcao")}>Paga no balcão</button>
            </div>
            <Erro c="pagamento" />
          </div>
        </div>

        {/* Observações */}
        <div>
          <label htmlFor="lioz-obs" className={lbl}><MessageSquare className={iconCls} /> Observações</label>
          <div className="flex flex-wrap gap-1 mb-1.5">
            {QUICK_OBS.map(({ label: l, value: v, icon: Icon }) => (
              <button key={v} type="button" onClick={() => toggleObs(v)} className={`flex items-center gap-1 ${chip(c.observacoes.includes(v))}`}>
                <Icon className="w-3 h-3" />{l}
              </button>
            ))}
          </div>
          <textarea id="lioz-obs" value={c.observacoes} onChange={(e) => mudar("observacoes", e.target.value)} maxLength={230}
            className={`${inpBase} border-[#2A2A2A] min-h-[60px] h-auto resize-y py-3`} placeholder="Notas adicionais..." rows={2} />
        </div>
      </div>

      {aviso && <p role="alert" className="text-sm text-[#FF8A80] mt-3" data-testid="lioz-aviso">{aviso}</p>}

      {/* Actions */}
      <div className="flex gap-3 mt-4">
        <button type="submit" disabled={enviando}
          className="flex-1 h-12 bg-[#F0D030] text-[#0A0A0A] font-bold text-base rounded-lg hover:bg-[#D4B828] hover:shadow-[0_0_16px_rgba(240,208,48,0.2)] disabled:opacity-50 transition-all cursor-pointer uppercase tracking-wider">
          {enviando ? "A Guardar..." : "Registar Transfer"}
        </button>
        <button type="button" onClick={limpar}
          className="h-12 px-6 bg-[#111] border border-[#2A2A2A] text-[#888] text-base rounded-lg hover:text-[#F5F5F5] transition-all cursor-pointer">
          Limpar
        </button>
      </div>
    </form>
  );
}
