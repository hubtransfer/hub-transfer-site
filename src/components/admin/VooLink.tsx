/* O número do voo como link para a pesquisa do Google (nova aba), no mesmo formato que o resto do sistema já usa
   (google.com/search?q=flight+<voo>). SÓ no painel do gestor: a app do motorista não usa isto. */

/** «TP 1234» → «tp1234»; vazio se não houver um número de voo plausível. */
export function codigoVoo(voo: unknown): string {
  const c = String(voo ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return c.length >= 3 && c.length <= 10 ? c : "";
}

export const urlVoo = (voo: unknown) =>
  codigoVoo(voo) ? `https://www.google.com/search?q=flight+${encodeURIComponent(String(voo).trim())}` : "";

export function IconeAviao({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
    </svg>
  );
}

export default function VooLink({ voo, className = "" }: { voo?: string | null; className?: string }) {
  const href = urlVoo(voo);
  if (!href) return null;
  const texto = String(voo).trim().toUpperCase();
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()} // o cartão abre/fecha ao clicar: o link não mexe nele
      aria-label={`Voo ${texto} no Google (abre numa nova aba)`}
      data-testid="voo-link"
      className={`inline-flex items-center gap-1 font-mono font-bold text-amber-400 hover:text-amber-300 underline underline-offset-2 ${className}`}
    >
      <IconeAviao />
      {texto}
    </a>
  );
}
