"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ArrowRight, Car, Check, Clock, Lock, ShieldCheck, CalendarCheck, Radar, Hourglass, Plane, MapPin } from "lucide-react";
import * as E from "./estilos";
import { CONFIG_RESERVA } from "@/lib/reserva/config";

/* Protótipo visual da /reserva, só para as capturas: dados de exemplo, nada é pedido ao servidor.
   Peças e classes da página inicial (estilos.ts). */

const IconeWhats = ({ cls = "w-5 h-5" }: { cls?: string }) => (
  <svg viewBox="0 0 24 24" className={`${cls} fill-current`} aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

function Topo() {
  return (
    <nav className="border-b border-[var(--hub-line)] px-6">
      <div className="max-w-5xl mx-auto h-16 flex items-center justify-between">
        <Image src="/motoristas/logo-hub.png" alt="HUB Transfer" width={944} height={234} sizes="140px" className="h-8 w-auto" priority />
      </div>
    </nav>
  );
}

/* ── 1. Formulário (passo «pessoas e malas») ── */
function Escolhas({ rotulo, de, ate, valor, nota }: { rotulo: string; de: number; ate: number; valor: number; nota?: string }) {
  return (
    <div>
      <p className={E.rotuloCampo}>{rotulo}</p>
      <div className="flex gap-1.5">
        {Array.from({ length: ate - de + 1 }, (_, i) => de + i).map((n) => (
          <button key={n} type="button" aria-pressed={valor === n} className={E.escolha(valor === n)}>
            {n === 7 ? "7+" : n}
          </button>
        ))}
      </div>
      {nota && <p className="text-[var(--hub-dim)] text-[10px] mt-1">{nota}</p>}
    </div>
  );
}

function Formulario() {
  return (
    <div className="max-w-[480px] mx-auto">
      <p className={`${E.rotuloMono} mb-5`}>Passo 4 de 7 · O seu pedido</p>
      <div className={E.cartao}>
        <h1 className="text-xl font-bold text-[var(--hub-white)] mb-5">Quantas pessoas e quantas malas?</h1>
        <div className="space-y-4">
          <Escolhas rotulo="Pessoas" de={1} ate={7} valor={3} />
          <Escolhas rotulo="Malas grandes" de={0} ate={7} valor={2} nota="de porão" />
          <Escolhas rotulo="Malas de cabine" de={0} ate={7} valor={1} nota="de mão" />
          <div className={E.banda}>
            <span className="text-[var(--hub-gold-texto)] flex-shrink-0 mt-0.5">
              <Car className="w-6 h-6" strokeWidth={1.5} />
            </span>
            <div>
              <p className="text-[var(--hub-white)] text-sm font-semibold">A sua viatura: MPV</p>
              <p className="text-[var(--hub-muted)] text-sm leading-relaxed">Até 4 pessoas e 4 malas grandes.</p>
            </div>
          </div>
          <button type="button" className={E.botao}>
            Continuar
            <ArrowRight className="w-4 h-4" />
          </button>
          <button type="button" className="block mx-auto text-[var(--hub-dim)] hover:text-[var(--hub-white)] text-[13px] transition-colors cursor-pointer py-2">
            Voltar
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── 2. Espera ── */
function Percurso() {
  const d = "M14 70 C 90 70, 110 18, 190 26 S 290 64, 326 22";
  return (
    <svg viewBox="0 0 340 92" className="w-full h-auto overflow-visible" aria-hidden="true">
      <defs>
        <mask id="res-mascara">
          <path className="res-linha" d={d} pathLength={1} fill="none" stroke="#fff" strokeWidth="12" strokeDasharray="1" strokeLinecap="round" />
        </mask>
      </defs>
      <path d={d} fill="none" stroke="var(--hub-line)" strokeWidth="2" strokeLinecap="round" />
      <path d={d} fill="none" stroke="var(--hub-gold-texto)" strokeWidth="3" strokeDasharray="10 7" strokeLinecap="round" mask="url(#res-mascara)" />
      <circle cx="14" cy="70" r="7" fill="var(--hub-graphite)" stroke="var(--hub-gold-texto)" strokeWidth="2.5" />
      <circle cx="326" cy="22" r="8" fill="var(--hub-gold)" stroke="var(--hub-gold-texto)" strokeWidth="1.5" />
    </svg>
  );
}

function Espera() {
  const feitos = ["Voo TP 1234, aterra às 14:30", "Percurso de 14 km", "MPV para 3 pessoas e 2 malas"];
  return (
    <div className="max-w-[480px] mx-auto">
      <p className={`${E.rotuloMono} mb-5`}>O seu pedido · W-0012</p>
      <div className={E.cartao}>
        <h1 className="text-xl font-bold text-[var(--hub-white)] mb-6">Estamos a planear a sua viagem.</h1>
        <Percurso />
        <div className="flex justify-between gap-4 mt-3 mb-7 text-xs">
          <span>
            <b className="block text-[var(--hub-white)] text-sm font-semibold">Aeroporto de Lisboa</b>
            <span className="text-[var(--hub-dim)] font-mono">5 dez. · 14:30</span>
          </span>
          <span className="text-right">
            <b className="block text-[var(--hub-white)] text-sm font-semibold">Hotel Avenida Palace</b>
            <span className="text-[var(--hub-dim)]">Lisboa</span>
          </span>
        </div>
        <ul className="space-y-4" aria-live="polite">
          {feitos.map((t) => (
            <li key={t} className="flex items-center gap-3">
              <Check className="w-6 h-6 text-[var(--hub-gold-texto)] flex-shrink-0" strokeWidth={2} />
              <span className="text-[var(--hub-white)] text-base font-semibold">{t}</span>
            </li>
          ))}
          <li className="flex items-center gap-3">
            <Hourglass className="w-6 h-6 text-[var(--hub-dim)] flex-shrink-0" strokeWidth={1.5} />
            <span className="text-[var(--hub-muted)] text-base font-semibold">A equipa está a confirmar o valor</span>
          </li>
        </ul>
        <div className="mt-7 pt-5 border-t border-[var(--hub-line)] flex items-start gap-2.5">
          <span className="text-[var(--hub-gold-texto)] mt-0.5">
            <IconeWhats cls="w-4 h-4" />
          </span>
          <p className="text-[var(--hub-muted)] text-sm leading-relaxed">Pode fechar esta página. Enviamos-lhe o valor por WhatsApp.</p>
        </div>
      </div>
    </div>
  );
}

/* ── 3. Valor e pagamento ── */
function Relogio({ segundos }: { segundos: number }) {
  const [resta, setResta] = useState(segundos);
  useEffect(() => {
    const id = setInterval(() => setResta((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const mm = String(Math.floor(resta / 60)).padStart(2, "0");
  const ss = String(resta % 60).padStart(2, "0");
  return (
    <p className="flex items-center gap-2 text-sm text-[var(--hub-muted)]" role="timer">
      <Clock className="w-4 h-4 text-[var(--hub-gold-texto)]" strokeWidth={1.5} />
      Valor reservado por{" "}
      <span className="font-mono text-[var(--hub-gold-texto)] tabular-nums">
        {mm}:{ss}
      </span>
    </p>
  );
}

function CartaoValor() {
  return (
    <div className={`${E.cartao} res-entrar`}>
      <p className={E.rotuloSeccao}>O seu valor</p>
      <p className="font-bold text-[var(--hub-white)] leading-none" style={{ ...E.letraTitulo, fontSize: "clamp(3.25rem, 12vw, 4.5rem)", letterSpacing: "-0.02em" }}>
        43 €
      </p>
      <div className="mt-5">
        <Relogio segundos={14 * 60 + 52} />
      </div>
    </div>
  );
}

function CartaoResumo() {
  const incluido = [
    { icone: <Radar className="w-5 h-5" strokeWidth={1.5} />, t: "Acompanhamento do voo" },
    { icone: <Clock className="w-5 h-5" strokeWidth={1.5} />, t: "Esperamos por si, mesmo que o voo atrase" },
  ];
  return (
    <div className={E.cartao}>
      <p className={E.rotuloSeccao}>A sua viagem</p>
      <ol className="relative">
        <li className="relative pl-9 pb-6">
          <span className="absolute left-[11px] top-7 bottom-0 w-px bg-[var(--hub-gold-texto)]/40" aria-hidden="true" />
          <span className="absolute left-0 top-0.5 w-6 h-6 rounded-full border-2 border-[var(--hub-gold-texto)] grid place-items-center text-[var(--hub-gold-texto)]" aria-hidden="true">
            <Plane className="w-3 h-3" strokeWidth={2} />
          </span>
          <p className="text-[var(--hub-white)] text-base font-semibold">Aeroporto de Lisboa</p>
          <p className="text-[var(--hub-muted)] text-sm">
            Sábado, 5 de dezembro · aterra às <span className="font-mono text-[var(--hub-gold-texto)]">14:30</span>
          </p>
          <p className="text-[var(--hub-dim)] text-xs font-mono mt-0.5">Voo TP 1234</p>
        </li>
        <li className="relative pl-9">
          <span className="absolute left-0 top-0.5 w-6 h-6 rounded-full bg-[var(--hub-gold)] border border-[var(--hub-gold-texto)] grid place-items-center text-[var(--hub-sobre-gold)]" aria-hidden="true">
            <MapPin className="w-3 h-3" strokeWidth={2.5} />
          </span>
          <p className="text-[var(--hub-white)] text-base font-semibold">Hotel Avenida Palace</p>
          <p className="text-[var(--hub-muted)] text-sm">Rua 1º de Dezembro 123, Lisboa</p>
        </li>
      </ol>
      <div className="flex flex-wrap gap-1.5 mt-5">
        {["3 pessoas", "2 malas grandes", "1 de cabine", "MPV"].map((p) => (
          <span key={p} className={E.pastilha(false)}>
            {p}
          </span>
        ))}
      </div>
      <div className="mt-6 pt-5 border-t border-[var(--hub-line)]">
        <p className={E.rotuloCampo}>Incluído no valor</p>
        <div className="flex flex-col gap-3 mt-3">
          {incluido.map((x) => (
            <div key={x.t} className={E.vantagem}>
              <span className={E.vantagemIcone}>{x.icone}</span>
              <span className={E.vantagemTexto}>{x.t}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Stripe() {
  return (
    <div className={E.cartao}>
      <p className={E.rotuloSeccao}>Pagamento</p>
      <div className="grid place-items-center min-h-[340px] rounded-xl border border-dashed border-[var(--hub-line-campo)] bg-[var(--hub-black)] text-center px-6">
        <div>
          <p className="text-[var(--hub-muted)] text-sm font-semibold">Formulário seguro da Stripe</p>
          <p className="text-[var(--hub-dim)] text-xs mt-1 leading-relaxed">
            No site real: cartão, Apple Pay e Google Pay, e o botão «Pagar 43,00 €» da Stripe.
          </p>
        </div>
      </div>
    </div>
  );
}

function Confianca() {
  const linhas = [
    { icone: <ShieldCheck className="w-5 h-5" strokeWidth={1.5} />, t: "Agência de viagens registada · RNAVT 12529" },
    { icone: <CalendarCheck className="w-5 h-5" strokeWidth={1.5} />, t: "Cancelamento grátis até 3 horas antes" },
    { icone: <IconeWhats />, t: "Dúvidas? Responda no WhatsApp desta conversa" },
  ];
  return (
    <div className="px-1">
      <div className="flex items-center gap-2.5 mb-3">
        <span className={E.vantagemIcone}>
          <Lock className="w-5 h-5" strokeWidth={1.5} />
        </span>
        <span className={E.vantagemTexto}>Pagamento processado pela Stripe</span>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-5 pl-[30px]">
        {CONFIG_RESERVA.meiosPagamento.map((m) => (
          <span key={m} className="h-7 px-2.5 grid place-items-center rounded-md border border-[var(--hub-line)] bg-[var(--hub-graphite)] text-[var(--hub-muted)] text-[11px] font-semibold">
            {m}
          </span>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {linhas.map((x) => (
          <div key={x.t} className={E.vantagem}>
            <span className={E.vantagemIcone}>{x.icone}</span>
            <span className={E.vantagemTexto}>{x.t}</span>
          </div>
        ))}
      </div>
      {/* nota do Google e foto da viatura: desligadas em CONFIG_RESERVA até haver dados verdadeiros */}
    </div>
  );
}

function Valor() {
  return (
    <div className="max-w-[480px] lg:max-w-5xl mx-auto">
      <h1 className="text-2xl md:text-4xl font-bold leading-tight text-[var(--hub-white)] mb-6 lg:mb-8 max-w-2xl" style={E.letraTitulo}>
        O seu motorista vai saber a que horas o seu avião aterra.
      </h1>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-8 lg:items-start">
        {/* computador: à esquerda valor e resumo; à direita a Stripe e a confiança, fixas ao rolar. Telemóvel: valor → resumo → Stripe → confiança */}
        <div className="flex flex-col gap-5">
          <CartaoValor />
          <CartaoResumo />
        </div>
        <div className="lg:sticky lg:top-6 flex flex-col gap-5">
          <Stripe />
          <Confianca />
        </div>
      </div>
    </div>
  );
}

export default function Prototipo({ ecra }: { ecra: string }) {
  return (
    <>
      <Topo />
      <main className="px-6 pt-8 pb-16 md:pt-12" style={{ background: "radial-gradient(ellipse 85% 65% at 50% 0%, var(--hub-graphite) 0%, var(--hub-black) 68%)" }}>
        {ecra === "espera" && <Espera />}
        {ecra === "valor" && <Valor />}
        {ecra === "formulario" && <Formulario />}
      </main>
    </>
  );
}
