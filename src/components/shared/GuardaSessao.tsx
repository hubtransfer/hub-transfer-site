"use client";

// 22/12: no painel da gestão e no portal do hotel, a recusa «sessao» do HUB-Central leva à entrada com o aviso. Uma vez só.
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { clearSession } from "@/lib/auth";
import { EVENTO_SESSAO_RECUSADA } from "@/lib/motoristaSessao";
import { LOGIN_SESSAO_ACABOU } from "@/lib/sessaoPainel";

export default function GuardaSessao() {
  const router = useRouter();
  const foi = useRef(false);
  useEffect(() => {
    const acabou = () => {
      if (foi.current) return;
      foi.current = true;
      clearSession();
      router.replace(LOGIN_SESSAO_ACABOU);
    };
    window.addEventListener(EVENTO_SESSAO_RECUSADA, acabou);
    return () => window.removeEventListener(EVENTO_SESSAO_RECUSADA, acabou);
  }, [router]);
  return null;
}
