import Image from "next/image";
import { CalendarCheck, Lock, MapPin, Plane, ShieldCheck, Star } from "lucide-react";
import * as E from "./estilos";
import { COMPANY } from "@/lib/constants";
import { CONFIG_RESERVA, type MeioPagamento } from "@/lib/reserva/config";
import { fmt, LOCALE, type Textos } from "@/lib/reserva/textos";
import type { Lingua } from "@/lib/reserva/contrato";

/* Peças partilhadas pelos ecrãs da /reserva (e pelo protótipo). Classes da página inicial (estilos.ts), versão clara. */

export function Topo() {
  return (
    <nav className="border-b border-[var(--hub-line)] px-6">
      <div className="max-w-5xl mx-auto h-16 flex items-center justify-between">
        {/* o logótipo de letras escuras (o da página inicial tem letras brancas e não se lê no fundo claro) */}
        <Image src="/motoristas/logo-hub.png" alt="HUB Transfer" width={944} height={234} sizes="140px" className="h-8 w-auto" priority />
      </div>
    </nav>
  );
}

export const IconeWhats = ({ cls = "w-5 h-5" }: { cls?: string }) => (
  <svg viewBox="0 0 24 24" className={`${cls} fill-current`} aria-hidden="true">
    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
  </svg>
);

/** A linha do percurso: desenha-se e repete devagar (reserva.css); parada com «reduzir movimento». */
export function LinhaPercurso() {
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

/* Logótipos dos meios de pagamento (só os ligados em CONFIG_RESERVA.meiosPagamento). */
const LogoVisa = () => (
  <svg viewBox="0 0 48 16" className="h-3.5 w-auto" role="img" aria-label="Visa">
    <text x="24" y="13.5" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontSize="15" fontWeight="900" fontStyle="italic" fill="#1A1F71">
      VISA
    </text>
  </svg>
);
const LogoMastercard = () => (
  <svg viewBox="0 0 32 20" className="h-5 w-auto" role="img" aria-label="Mastercard">
    <circle cx="12" cy="10" r="8" fill="#EB001B" />
    <circle cx="20" cy="10" r="8" fill="#F79E1B" />
    <path d="M16 3.07a8 8 0 0 1 0 13.86 8 8 0 0 1 0-13.86z" fill="#FF5F00" />
  </svg>
);
const NOMES_MEIOS: Record<MeioPagamento, string> = {
  visa: "Visa",
  mastercard: "Mastercard",
  amex: "American Express",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  mb_way: "MB WAY",
};
function LogoMeio({ m }: { m: MeioPagamento }) {
  const caixa = "h-8 min-w-[48px] px-2 grid place-items-center rounded-md border border-[var(--hub-line)] bg-[var(--hub-graphite)]";
  if (m === "visa") return <span className={caixa}><LogoVisa /></span>;
  if (m === "mastercard") return <span className={caixa}><LogoMastercard /></span>;
  return <span className={`${caixa} text-[var(--hub-white)] text-[11px] font-semibold`}>{NOMES_MEIOS[m]}</span>;
}

/** Os sinais de confiança, por baixo da Stripe. Só o que é verdade. */
export function Confianca({ t, whatsapp }: { t: Textos; whatsapp: boolean }) {
  const nota = CONFIG_RESERVA.notaGoogle;
  const linhas = [
    { icone: <ShieldCheck className="w-5 h-5" strokeWidth={1.5} />, texto: fmt(t.rnavt, { n: COMPANY.rnavt }) },
    { icone: <CalendarCheck className="w-5 h-5" strokeWidth={1.5} />, texto: t.cancelamento },
    ...(whatsapp ? [{ icone: <IconeWhats />, texto: t.duvidas }] : []),
    ...(nota
      ? [{ icone: <Star className="w-5 h-5" strokeWidth={1.5} />, texto: fmt(t.avaliacoesGoogle, { e: nota.estrelas.toLocaleString("pt-PT"), n: nota.avaliacoes }) }]
      : []),
  ];
  return (
    <div className="px-1">
      <div className={`${E.vantagem} mb-3`}>
        <span className={E.vantagemIcone}>
          <Lock className="w-5 h-5" strokeWidth={1.5} />
        </span>
        <span className={E.vantagemTexto}>{t.stripe}</span>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-5 pl-[30px]">
        {CONFIG_RESERVA.meiosPagamento.map((m) => (
          <LogoMeio key={m} m={m} />
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {linhas.map((x) => (
          <div key={x.texto} className={E.vantagem}>
            <span className={E.vantagemIcone}>{x.icone}</span>
            <span className={E.vantagemTexto}>{x.texto}</span>
          </div>
        ))}
      </div>
      {CONFIG_RESERVA.fotoViatura && (
        <Image
          src={CONFIG_RESERVA.fotoViatura.src}
          alt={CONFIG_RESERVA.fotoViatura.alt}
          width={880}
          height={495}
          sizes="(min-width: 1024px) 440px, 100vw"
          className="mt-6 w-full h-auto rounded-2xl border border-[var(--hub-line)]"
        />
      )}
    </div>
  );
}

/* ── O resumo da viagem como percurso ── */

export interface DadosPercurso {
  sentido: string;
  data: string; // yyyy-MM-dd
  hora: string;
  voo: string;
  origem: string;
  destino: string;
  pessoas: number;
  malasGrandes: number;
  malasCabine: number;
  criancas: number;
  viatura: string; // «MPV» | «a confirmar»
  tour: string;
}

/** «2026-12-05» → «Sábado, 5 de dezembro» (na língua da página). */
export function dataLonga(data: string, lingua: Lingua): string {
  const m = data.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return data;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  const s = d.toLocaleDateString(LOCALE[lingua], { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function pastilhasViagem(p: DadosPercurso, t: Textos): string[] {
  const n = (um: string, varios: string, x: number) => (x === 1 ? um : fmt(varios, { n: x }));
  return [
    n(t.umaPessoa, t.nPessoas, p.pessoas),
    ...(p.malasGrandes ? [n(t.umaMalaGrande, t.nMalasGrandes, p.malasGrandes)] : []),
    ...(p.malasCabine ? [fmt(t.nMalasCabine, { n: p.malasCabine })] : []),
    ...(p.criancas ? [n(t.umaCrianca, t.nCriancas, p.criancas)] : []),
    p.viatura === "MPV" ? "MPV" : t.viaturaAConfirmar,
  ];
}

export function Percurso({ p, t, lingua }: { p: DadosPercurso; t: Textos; lingua: Lingua }) {
  const chegada = p.sentido === "chegada";
  const quando = `${dataLonga(p.data, lingua)} · `;
  const hora = (chegada ? t.aterraAs : t.recolhaAs).split("{h}"); // o texto à volta da hora, que vai a dourado
  return (
    <>
      {p.tour && <p className="text-[var(--hub-white)] text-base font-semibold mb-4">{p.tour}</p>}
      <ol>
        <li className="relative pl-9 pb-6">
          <span className="absolute left-[11px] top-7 bottom-0 w-px bg-[var(--hub-gold-texto)]/40" aria-hidden="true" />
          <span
            className="absolute left-0 top-0.5 w-6 h-6 rounded-full border-2 border-[var(--hub-gold-texto)] grid place-items-center text-[var(--hub-gold-texto)]"
            aria-hidden="true"
          >
            {chegada ? <Plane className="w-3 h-3" strokeWidth={2} /> : <MapPin className="w-3 h-3" strokeWidth={2} />}
          </span>
          <p className="text-[var(--hub-white)] text-base font-semibold">{p.origem}</p>
          <p className="text-[var(--hub-muted)] text-sm">
            {quando}
            {hora[0]}
            <span className="font-mono text-[var(--hub-gold-texto)]">{p.hora}</span>
            {hora[1]}
          </p>
          {p.voo && <p className="text-[var(--hub-dim)] text-xs font-mono mt-0.5">{fmt(t.vooN, { v: p.voo })}</p>}
        </li>
        <li className="relative pl-9">
          <span
            className="absolute left-0 top-0.5 w-6 h-6 rounded-full bg-[var(--hub-gold)] border border-[var(--hub-gold-texto)] grid place-items-center text-[var(--hub-sobre-gold)]"
            aria-hidden="true"
          >
            <MapPin className="w-3 h-3" strokeWidth={2.5} />
          </span>
          <p className="text-[var(--hub-white)] text-base font-semibold">{p.destino || t.regressoOrigem}</p>
        </li>
      </ol>
      <div className="flex flex-wrap gap-1.5 mt-5">
        {pastilhasViagem(p, t).map((x) => (
          <span key={x} className={E.pastilha(false)}>
            {x}
          </span>
        ))}
      </div>
    </>
  );
}

/** Caixa de aviso (no lugar de um ecrã quando há uma mensagem simples para o cliente). */
export function Aviso({ titulo, texto, children }: { titulo: string; texto?: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-[480px] mx-auto">
      <div className={E.cartao}>
        <h1 className="text-xl font-bold text-[var(--hub-white)] mb-3">{titulo}</h1>
        {texto && <p className="text-[var(--hub-muted)] text-base leading-relaxed">{texto}</p>}
        {children}
      </div>
    </div>
  );
}
