import type { Metadata, Viewport } from "next";
import "./assistente.css";

/* /assistente — CRM da assistente. 05/12: a identidade do /login (fundo #0A0A0A, amarelo da HUB, o logótipo e a letra
   do site: Plus Jakarta Sans e JetBrains Mono, que já vêm do layout raiz). Sempre escuro. */

export const metadata: Metadata = {
  title: "CRM da assistente — HUB Transfer",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = {
  themeColor: "#0A0A0A",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function LayoutAssistente({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
