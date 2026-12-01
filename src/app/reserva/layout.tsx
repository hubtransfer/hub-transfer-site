import type { Metadata, Viewport } from "next";
import "./reserva.css";

/* /reserva — a reserva pela página (Frente A). O aspeto é o da página inicial (a que fala com clientes), na versão clara (.claro em globals.css): as mesmas letras
   (Plus Jakarta Sans, do layout raiz), os mesmos tokens (--hub-gold, --hub-graphite, --hub-line…) e as mesmas classes dos
   cartões, rótulos, campos e botões (src/components/reserva/estilos.ts). reserva.css só tem os dois movimentos da página.
   Página fora dos menus, do mapa do site e do Google (noindex). */

export const metadata: Metadata = {
  title: "Reserva | HUB Transfer",
  description: null,
  keywords: null,
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  themeColor: "#F7F7F4",
  colorScheme: "light",
  viewportFit: "cover",
};

export default function ReservaLayout({ children }: { children: React.ReactNode }) {
  return <div className="claro bg-background text-foreground min-h-screen overflow-x-hidden">{children}</div>;
}
