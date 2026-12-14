/* Faixa da Talixo (14/12/2026) — SÓ no motorista, no cartão laranja da Talixo, no lugar da barra de
   4 passos e do gesto de concluir. Só o aviso, sem botão: todos os motoristas têm a app da Talixo e a
   sincronização com o HUB-Central é feita pela vigia na VPS. Painel preto com letras laranja
   (.talixo-painel: a regra «texto preto no cartão laranja» não lhe toca).
   Exceção ao «o motorista nunca vê a operadora»: o nome aparece no cartão da Talixo e no ecrã de paragem. */

export default function FaixaTalixo() {
  return (
    <div data-testid="faixa-talixo" role="note" className="talixo-painel mx-4 my-2 rounded-xl bg-[#0A0A0A] px-4 py-3">
      <p className="text-center text-base font-extrabold leading-snug text-[#FF7A00]">
        Faça esta viagem na app da Talixo
      </p>
    </div>
  );
}
