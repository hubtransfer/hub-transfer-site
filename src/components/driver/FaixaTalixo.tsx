"use client";

/* Faixa da Talixo (14/12/2026) — SÓ no motorista, no lugar da barra de 4 passos e do
   gesto de concluir. Só o aviso, sem botão: todos os motoristas têm a app da Talixo e
   a sincronização com o HUB-Central é feita pela vigia na VPS.
   Única exceção ao «o motorista nunca vê a operadora»: o nome aparece aqui.
   O brilho (.faixa-talixo) é uma luz que passa por trás do texto; o texto fica sempre
   por cima, com contraste alto (preto sobre dourado). Com as animações desligadas no
   telemóvel, a faixa fica parada. */

export default function FaixaTalixo() {
  return (
    <div
      data-testid="faixa-talixo"
      role="note"
      className="faixa-talixo mx-4 my-2 rounded-2xl px-4 py-4"
    >
      <p className="relative text-center text-base font-extrabold leading-snug text-[#0A0A0A]">
        Faça esta viagem na app da Talixo
      </p>
    </div>
  );
}
