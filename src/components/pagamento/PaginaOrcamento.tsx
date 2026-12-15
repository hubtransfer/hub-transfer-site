import { precoTxt, type Lingua, type PaginaOrcamento as Pagina } from "@/lib/crm/linkSite";
import { TEXTOS_ORCAMENTO, dataHoraTxt, lugarNaLingua, pontosDaPagina } from "@/lib/venda/textosOrcamento";

/* 15/12 — a PÁGINA DO ORÇAMENTO (/p/XXXXXX), com os textos definitivos do Junior. Ordem: título e subtítulo → rota, dia e hora,
   passageiros → nota da consultora (se houver) → os 3 pontos → preço → o ÚNICO botão → rodapé. Sem a viatura.
   Com desconto: o preço da tabela (o do sistema) riscado em letra grande, e o preço de hoje mais pequeno, com o prazo. */
export default function PaginaOrcamento({ url, L, p, classe }: { url: string; L: Lingua; p: Pagina; classe: string }) {
  const t = TEXTOS_ORCAMENTO[L];
  const comDesconto = p.tabela > p.cent && p.cent > 0;
  const pct = comDesconto ? Math.round(((p.tabela - p.cent) * 100) / p.tabela) : 0;
  return (
    <div lang={L.toLowerCase()} className={`lx ${classe}`} data-curto="orcamento" data-pagina="orcamento">
      <main className="lx-wrap pg-main">
        <section className="pg-cartao or-cartao" aria-labelledby="or-titulo">
          <h1 id="or-titulo" className="pg-titulo" data-testid="orcamento-titulo">
            {t.titulo}
          </h1>
          <p className="or-sub" data-testid="orcamento-subtitulo">
            {t.subtitulo}
          </p>

          {p.origem && p.destino ? (
            <dl className="or-rota" data-testid="orcamento-rota">
              <span className="or-pt" aria-hidden />
              <div>
                <dt>{t.de}</dt>
                <dd>{lugarNaLingua(L, p.origem)}</dd>
              </div>
              <span className="or-ln" aria-hidden />
              <span />
              <span className="or-pt or-pt--f" aria-hidden />
              <div>
                <dt>{t.para}</dt>
                <dd>{lugarNaLingua(L, p.destino)}</dd>
              </div>
            </dl>
          ) : (
            p.ds && <p className="pg-texto pg-texto--forte">{p.ds}</p>
          )}
          <div className="or-det">
            {p.data && (
              <div>
                {t.dia}
                <b data-testid="orcamento-data">{dataHoraTxt(p.data)}</b>
              </div>
            )}
            {p.pessoas > 0 && (
              <div>
                {t.passageiros}
                <b data-testid="orcamento-passageiros">{p.pessoas}</b>
              </div>
            )}
          </div>

          {p.nota && (
            <div className="or-nota" data-testid="orcamento-nota">
              <p className="or-nota-titulo">{t.notaTitulo}</p>
              <p>{p.nota}</p>
            </div>
          )}

          <ul className="or-pontos" data-testid="orcamento-pontos">
            {pontosDaPagina(L, p.origem).map((x) => (
              <li key={x.titulo}>
                <span className="or-visto" aria-hidden>
                  <svg viewBox="0 0 24 24" width="14" height="14">
                    <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span>
                  <b>{x.titulo}</b>
                  {x.texto}
                </span>
              </li>
            ))}
          </ul>

          <div className="or-precos" data-testid="orcamento-precos">
            {comDesconto ? (
              <>
                <div className="or-rotulo">{t.tabela}</div>
                <div className="or-tabela" data-testid="orcamento-tabela">
                  <s>{precoTxt(L, p.tabela)}</s>
                </div>
                <div className="or-rotulo or-rotulo--hoje">{t.precoHoje}</div>
                <div className="or-valor or-valor--hoje" data-testid="orcamento-valor">
                  {precoTxt(L, p.cent)}
                  <span className="or-pct">−{pct} %</span>
                </div>
                {p.ate > 0 && (
                  <p className="or-prazo" data-testid="orcamento-prazo">
                    {t.prazo}
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="or-rotulo">{t.precoFechado.titulo}</div>
                <div className="or-valor" data-testid="orcamento-valor">
                  {precoTxt(L, p.cent)}
                </div>
              </>
            )}
          </div>

          <a className="or-pagar" href={url} rel="nofollow" data-testid="orcamento-pagar">
            {t.pagar.replace("{preco}", precoTxt(L, p.cent))}
          </a>
          <p className="or-seguro" data-testid="orcamento-rodape">
            {t.rodape}
          </p>
        </section>
      </main>
    </div>
  );
}
