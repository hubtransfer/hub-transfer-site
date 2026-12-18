"use client";
// O link de pagamento no ecrã: o QR (feito no aparelho, nunca por um serviço de fora), o link e até quando vale.
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { quandoTxt } from "@/lib/hotel/portal";

export default function LinkQr({ url, expiraEm, nome }: { url: string; expiraEm?: string; nome?: string }) {
  const [img, setImg] = useState("");
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    let vivo = true;
    QRCode.toDataURL(url, { margin: 1, width: 480, errorCorrectionLevel: "M" })
      .then((d) => { if (vivo) setImg(d); })
      .catch(() => { if (vivo) setImg(""); });
    return () => { vivo = false; };
  }, [url]);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { /* sem acesso */ }
  };
  return (
    <div className="bg-white rounded-2xl p-5 text-center max-w-xs mx-auto" data-testid="lioz-qr">
      <p className="text-sm text-[#333] font-semibold">Pagamento com cartão{nome ? ` · ${nome}` : ""}</p>
      <p className="text-xs text-[#444] mt-0.5">O hóspede aponta a câmara do telemóvel ao código.</p>
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt={`QR do link de pagamento: ${url}`} width={240} height={240} className="mx-auto my-3 w-60 h-60" data-testid="lioz-qr-img" />
      ) : (
        <div className="w-60 h-60 mx-auto my-3 bg-[#EEE] rounded animate-pulse" />
      )}
      <p className="font-mono text-sm text-black break-all" data-testid="lioz-qr-url">{url}</p>
      {expiraEm && <p className="text-xs text-[#444] mt-1">Vale até {quandoTxt(expiraEm)}</p>}
      <p className="text-xs text-[#444] mt-2">A HUB envia também o link ao hóspede por WhatsApp.</p>
      <button type="button" onClick={copiar} className="mt-3 h-9 px-4 rounded-lg bg-black text-white text-sm font-bold cursor-pointer">
        {copiado ? "Copiado ✓" : "Copiar link"}
      </button>
    </div>
  );
}
