/* As peças da página inicial (src/app/page.tsx) para a /reserva: as mesmas formas, tamanhos, cantos, espaçamentos e letras,
   com as cores sempre pelos tokens HUB 2.0 (--hub-…), para servirem na versão clara (.claro, em globals.css) e na escura.
   Cada uma diz de onde vem. Não inventar peças novas aqui: se faltar uma, procurar primeiro na página inicial. */

/** Cartão das categorias da frota (#why). */
export const cartao = "rounded-2xl border border-[var(--hub-line)] bg-[var(--hub-graphite)] p-6";

/** Banda fina dos passeios (#why), para a viatura e avisos. */
export const banda = "rounded-2xl border border-[var(--hub-line)] bg-[var(--hub-black)] px-6 py-5 flex items-start gap-4";

/** Rótulo dourado por cima das secções («O PROBLEMA», «GARANTIA»…). */
export const rotuloSeccao = "text-[var(--hub-gold-texto)] text-xs tracking-[0.25em] uppercase font-semibold font-body mb-4";

/** Rótulo dourado em mono do herói. */
export const rotuloMono = "text-[var(--hub-gold-texto)] text-[10px] md:text-xs tracking-[0.14em] md:tracking-[0.28em] uppercase font-mono";

/** Rótulo dos campos do formulário de reserva (gaveta). */
export const rotuloCampo = "text-[var(--hub-gold-texto)] text-[10px] tracking-wider uppercase block mb-1.5";

/** Letra dos títulos. */
export const letraTitulo = { fontFamily: "var(--font-display)" } as const;

/** Texto: principal, secundário e notas. */
export const textoForte = "text-[var(--hub-white)]";
export const textoSec = "text-[var(--hub-muted)]";
export const textoNota = "text-[var(--hub-dim)]";

/** Campo de texto da gaveta. Na /reserva a letra sobe a 16 px (text-base): abaixo disso o iPhone faz zoom ao tocar. */
export const campo =
  "w-full h-[44px] bg-[var(--hub-graphite)] border border-[var(--hub-line-campo)] rounded-lg px-3 text-[var(--hub-white)] text-base placeholder-[var(--hub-dim)] focus:outline-none focus:border-[var(--hub-gold-texto)] transition-colors";

/** Botões de escolha (passageiros 1–7+, malas 0–7+) da gaveta. */
export const escolha = (ativo: boolean) =>
  `flex-1 h-10 text-sm font-medium rounded-lg border transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hub-gold-texto)] ${
    ativo
      ? "bg-[var(--hub-gold)] border-[var(--hub-gold-texto)] text-[var(--hub-sobre-gold)]"
      : "bg-[var(--hub-graphite)] border-[var(--hub-line-campo)] text-[var(--hub-muted)]"
  }`;

/** Pastilhas (✈ Aeroporto, Cascais…) da gaveta. */
export const pastilha = (ativo: boolean) =>
  `text-[11px] px-2.5 py-1 rounded-full border transition-colors ${
    ativo
      ? "border-[var(--hub-gold-texto)] text-[var(--hub-white)] bg-[var(--hub-gold-fundo)]"
      : "border-[var(--hub-line)] text-[var(--hub-muted)]"
  }`;

/** Botão principal da gaveta («Solicitar orçamento»). */
export const botao =
  "flex items-center justify-center gap-2 w-full h-12 bg-[var(--hub-gold)] border border-[var(--hub-gold-texto)] text-[var(--hub-sobre-gold)] text-[13px] font-bold tracking-[0.12em] uppercase rounded-lg hover:bg-[var(--hub-gold)]/90 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--hub-gold-texto)]";

/** Linha de vantagem com ícone dourado (#why, «3 features»). */
export const vantagem = "flex items-center gap-2.5";
export const vantagemIcone = "text-[var(--hub-gold-texto)] flex-shrink-0";
export const vantagemTexto = "text-[var(--hub-white)] text-sm font-semibold";

/** Erro junto ao campo (token --hub-erro, 4,5:1 ou mais nas duas versões). */
export const erro = "text-[var(--hub-erro)] text-sm font-medium mt-1.5";
