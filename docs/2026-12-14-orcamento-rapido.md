# Orçamento rápido (desenho v2) — 14/12/2026

## O que é
O modo **Rápido** do «Fechar a venda» no CRM (/assistente). O modo **Completo** é o formulário de sempre.
- «De» e «Para»: o campo do Google sempre à vista + botões (Aeroporto, Lisboa, Sintra, Cascais, Caparica). Os de «Para» mostram o
  preço da tabela do Sedan (22 / 35 / 35 / 42 €); «Outro sítio» vai ao campo do Google (pede preço).
- O carro: os preços da tabela valem como o servidor os dá hoje, de 1 a 4 pessoas e 4 malas, em qualquer carro (decisão do Junior,
  14/12, até ele confirmar Sedan/MPV — a tabela do servidor e a /reserva não mudam); mais do que isso não cabe num carro → HUB Preços.
  O ecrã diz só «Um carro», e a IA recebe «um carro (até 4 pessoas e 4 malas)».
- A hora: seletor de 5 em 5 minutos (também no modo Completo). O dia: Hoje / Amanhã / escolher.
- O desconto: 0 / −5 / −10 / −15 %; acima do máximo dela, tracejado e vai ao grupo. O riscado é sempre o preço da tabela.
- A «Nota sobre o local»: o vigia avisa em português simples e trava o botão; «Melhorar» (opcional) dá uma sugestão que ela pode usar
  ou não; a língua vem do indicativo; a tradução aparece como o cliente a vai ver; se a tradução falhar, a nota não vai (o orçamento
  segue, «Gerar o link (sem a nota)»).
- O link: o mesmo caminho de sempre (aprovação, link, WhatsApp, «✅ Pago»); a nota vai com o link (o site confere-a outra vez).

## A página do orçamento (/p/XXXXXX)
Mostra a rota, o dia e a hora, o carro e as pessoas, a nota, o preço (o da tabela riscado só com desconto, e até quando vale) e
«Pagar X €» → Stripe. **Desligada**: só aparece com a variável `ORCAMENTO_PAGINA=1` na Vercel, ou abrindo o link com `?orcamento=1`
(a venda de teste). Sem isso, o link vai direto à Stripe, como hoje — também no «Fechar venda».

### Textos novos para o cliente (aprovados SÓ para a venda de teste; os definitivos, nas 5 línguas, vêm do Junior antes de ORCAMENTO_PAGINA=1) — `src/lib/venda/textosOrcamento.ts`
| | PT | EN |
|---|---|---|
| título | O seu transfer | Your transfer |
| dia | Dia e hora | Date and time |
| carro | Carro | Car |
| tabela | Preço da tabela | Standard price |
| o seu preço | O seu preço | Your price |
| prazo | Este preço vale até às 23:59 de {dia} (hora de Lisboa). | This price is valid until 23:59 on {dia} (Lisbon time). |
| botão | Pagar {preço} | Pay {preço} |
| rodapé | Pagamento seguro pela Stripe. | Secure payment by Stripe. |
(ES, FR e IT no ficheiro.)

## A venda de teste de 1 € (antes de ligar a página para todos)
1. Com o OK do Junior: juntar o ramo ao master e publicar (a página fica desligada). Pôr a `GEMINI_API_KEY` na Vercel.
2. No CRM: «+ Novo cliente» com o telemóvel do Junior → **Completo** (o Rápido não tem preço livre) → Transfer, Aeroporto → um
   hotel em Lisboa, amanhã → preço **1** € → «Pedir aprovação» → aprovar no grupo HUB Preços.
3. O link aparece. Abri-lo no telemóvel com **`?orcamento=1`** no fim (ex.: `https://hubtransfer.pt/p/ABCDEF?orcamento=1`): ver a
   página (rota, dia, preço 1,00 €) → «Pagar 1,00 €» → pagar com cartão.
4. Conferir: o CRM passa a «✅ Pago»; a viagem entra na Central (apagá-la/cancelá-la depois); na Stripe, reembolsar o 1 €.
5. A nota: num orçamento Rápido normal (sem pagar), escrever uma nota, gerar o link e abri-lo com `?orcamento=1`: a nota aparece.
6. Correu bem → `ORCAMENTO_PAGINA=1` na Vercel e publicar outra vez: a página passa a aparecer a todos os clientes.

## Testes
`tests/orcamento-rapido.test.mjs` (contas, passe da IA, nota na página), `tests/crm-link-site.test.mjs` (a nota e a viagem na sessão
da Stripe), `tests/assistente.e2e.mjs` («orçamento rápido» no iPhone e no computador, com a IA e o link simulados).
A página /p/… com a Stripe verdadeira não tem teste automático: vê-se na venda de teste.
