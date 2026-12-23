// As peças de estilo do CRM da assistente (as do /login): partilhadas pela página e pela venda na chamada (07/12).

export const BOTAO =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-[15px] font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40";
export const BOTAO_OURO = `${BOTAO} bg-[var(--ouro)] text-[#0a0a0a] hover:bg-[var(--ouro-hover)]`;
export const BOTAO_LINHA = `${BOTAO} border border-[var(--linha)] bg-white/[0.03] text-[var(--texto)] hover:border-[var(--ouro)]/50`;
export const BOTAO_PEQUENO =
  "inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--linha)] px-3 text-sm font-medium text-[var(--fraco)] transition hover:border-[var(--ouro)]/50 hover:text-[var(--texto)]";
/** 22/12: «Ligar» e «Fazer orçamento» na linha da lista: metade da largura no telemóvel, pequenos no computador. */
export const BOTAO_NA_LINHA =
  "inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold whitespace-nowrap transition active:scale-[0.98] sm:h-9 sm:flex-none";
export const CARTAO = "rounded-xl border border-[var(--linha)] bg-[var(--cartao)]";
export const ROTULO = "crm-mono text-[10px] font-medium tracking-[0.18em] text-[var(--ouro)] uppercase";
export const ESCOLHA = (sel: boolean) =>
  sel ? "border-[var(--ouro)] bg-[var(--ouro-suave)] text-[var(--ouro)]" : "border-[var(--linha)] bg-white/[0.03] text-[var(--texto)] hover:border-[#3a3a3a]";
/** Os campos de texto (16 px: o iPhone não aumenta a página ao tocar). */
export const CAMPO =
  "w-full rounded-lg border border-[var(--linha)] bg-white/[0.06] px-3 text-base text-[var(--texto)] placeholder:text-[#666] focus:border-[var(--ouro)] focus:outline-none";
