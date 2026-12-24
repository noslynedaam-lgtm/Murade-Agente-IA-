// Confere a resposta da IA contra o que foi realmente recuperado: lei, artigo, link e número que não estão nas fontes não saem como certeza.
import { dominioOficial } from '../consultor/fontes';
import type { Achado, BaseDeLeis } from './base';
import { NORMAS, type Norma } from './catalogo';
import { normalizarPergunta, numeroArtigo } from './texto';

export type FonteWeb = { titulo: string; url: string; oficial: boolean };
export type Conferencia = { texto: string; naoConferidos: string[]; confirmados: string[]; confianca: 'alta' | 'media' | 'baixa' };

const RE_ART = /\b[Aa]rts?(?:igos?)?\.?\s*(\d{1,3}(?:\.\d{3})+|\d{1,4})\s*[ºo°]?((?:\s?-\s?[A-Z]{1,2}(?![a-zà-ú]))?)/g;
const RE_LEI = /\b(Lei Complementar|LC|Lei|Decreto-Lei|Decreto|Resolu[cç][aã]o(?: CGSN| CGIBS| do Senado)?|Instru[cç][aã]o Normativa(?: RFB)?|IN(?: RFB)?|Portaria|Emenda Constitucional|EC|Conv[eê]nio(?: ICMS)?|Medida Provis[oó]ria|MP)\s*(?:n[ºo°.]*\s*)?(\d{1,3}(?:\.\d{3})+|\d{1,5})(?:\s*\/\s*(\d{2,4}))?/g;
const limpo = (s: string) => normalizarPergunta(s);
const semPonto = (s: string) => s.replace(/\./g, '');
const acharNorma = (trecho: string): Norma | undefined => { const t = limpo(trecho); let melhor: Norma | undefined; let pos = Infinity; for (const n of NORMAS) { const m = n.ap.exec(t); if (m && m.index < pos) { pos = m.index; melhor = n; } } return melhor; };

export type Contexto = { achados: Achado[]; textosExtras?: string[]; linksExtras?: string[]; web?: FonteWeb[]; pergunta?: string; calculo?: boolean; base?: BaseDeLeis };

export function conferirCitacoes(resposta: string, c: Contexto): Conferencia {
  const naoConferidos = new Set<string>(); const confirmados = new Set<string>();
  const corpo = [...c.achados.map((a) => `${a.titulo} art. ${a.artigo} ${a.contexto ?? ''} ${a.texto}`), ...(c.textosExtras ?? []), c.pergunta ?? ''].join('\n'); const corpoN = limpo(corpo);
  const webOficial = (c.web ?? []).filter((w) => w.oficial); const temWeb = webOficial.length > 0;
  const hostWeb = new Set(webOficial.map((w) => w.titulo.toLowerCase().replace(/^www\./, '')));

  // 1) Links: só os das fontes usadas, os da base ou a página inicial de um site oficial.
  const chaveUrl = (u: string) => u.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[).,;:]+$/, '').replace(/\/$/, '').toLowerCase();
  const permitidos = new Set([...c.achados.map((a) => a.link), ...(c.linksExtras ?? []), ...(c.web ?? []).map((w) => w.url), ...NORMAS.map((n) => n.link)].filter(Boolean).map(chaveUrl));
  let texto = resposta.replace(/https?:\/\/[^\s)\]>"'*]+/g, (u) => {
    if (permitidos.has(chaveUrl(u)) || corpo.includes(u.replace(/[).,;:]+$/, ''))) return u;
    try { const x = new URL(u.replace(/[).,;:]+$/, '')); if (dominioOficial(x.hostname)) { if (x.pathname === '/' || x.pathname === '') return u; naoConferidos.add(`um endereço do site ${x.hostname}`); return `https://${x.hostname}`; } } catch { /* endereço quebrado */ }
    naoConferidos.add('link de site não oficial'); return '(link retirado: não é fonte oficial conferida)';
  });

  // 2) Artigos: precisam estar nos trechos, ou existir no texto integral guardado, ou a norma ter sido aberta na pesquisa oficial.
  const frases = texto.replace(/\b([Aa]rts?|n|inc|al|[Cc]l)\.\s+/g, '$1 ').split(/(?<=[.;!?\n])\s+(?=[A-ZÀ-Ú0-9📌🔗•*-])/); let ultimaNorma: Norma | undefined;
  for (const f of frases) {
    const daFrase = acharNorma(f);
    for (const m of f.matchAll(RE_ART)) {
      const art = numeroArtigo(semPonto(m[1]) + m[2].replace(/\s/g, '')); const perto = f.slice(m.index!, m.index! + 110);
      const norma = acharNorma(perto) ?? daFrase ?? (/\b(mesma lei|desta lei|da lei)\b/.test(limpo(perto)) || !RE_LEI.test(perto) ? ultimaNorma : undefined); RE_LEI.lastIndex = 0;
      const rotulo = `art. ${semPonto(m[1])}${m[2].replace(/\s/g, '')}${norma ? ` da norma ${norma.curto}` : ''}`;
      if (norma) {
        const nosTrechos = c.achados.some((a) => a.norma === norma.id && numeroArtigo(a.artigo) === art);
        const lido = nosTrechos ? undefined : c.base?.lerArtigo(norma.id, art, 200);
        if (nosTrechos || lido || c.base?.fichaDo(norma.id, art)) confirmados.add(rotulo);
        else if (new RegExp(`\\bart(s|igos?)? (\\d+ (e )?)*${art.replace('-', ' ')}\\b`).test(corpoN) && norma.ap.test(corpoN)) confirmados.add(rotulo);
        else if (lido === undefined && temWeb && [...hostWeb].some((h) => norma.link.includes(h))) confirmados.add(rotulo);
        else naoConferidos.add(rotulo + (lido === null ? ' (não existe ou foi revogado no texto que tenho)' : ''));
      } else if (!new RegExp(`\\bart(s|igos?)? (\\d+ (e )?)*${art.replace('-', ' ')}\\b`).test(corpoN) && !temWeb) naoConferidos.add(rotulo);
    }
    if (daFrase) ultimaNorma = daFrase;
  }
  // 3) Leis citadas pelo número: conhecidas da base ou escritas nas fontes.
  for (const m of texto.matchAll(RE_LEI)) {
    const num = semPonto(m[2]); if (acharNorma(m[0]) || new RegExp(`\\b${num}\\b`).test(corpoN) || temWeb) continue;
    naoConferidos.add(`${m[1]} ${m[2]}${m[3] ? `/${m[3]}` : ''}`);
  }
  // 4) Percentuais e valores: têm de estar escritos nas fontes (conta feita a pedido da pessoa não entra).
  if (!c.calculo) {
    const numerosFonte = new Set([...corpo.matchAll(/(\d+(?:[.,]\d+)*)\s*%/g)].map((m) => m[1].replace('.', ',').replace(/,0+$/, '')));
    for (const m of texto.matchAll(/(\d+(?:[.,]\d+)*)\s*%/g)) { const v = m[1].replace('.', ',').replace(/,0+$/, ''); if (!numerosFonte.has(v) && !temWeb) naoConferidos.add(`${m[1]}%`); }
    const valor = (s: string) => s.replace(/\./g, '').replace(/,00$/, ''); const reais = new Set([...corpo.matchAll(/R\$\s*(\d[\d.]*(?:,\d{2})?)/g)].map((m) => valor(m[1])));
    for (const m of texto.matchAll(/R\$\s*(\d[\d.]*(?:,\d{2})?)(\s*(?:mil|milh))?/g)) { const v = valor(m[1].replace(/\.$/, '')); const mult = m[2] ? (/milh/.test(m[2]) ? 1e6 : 1e3) : 1; const cheio = mult > 1 ? String(Math.round(parseFloat(v.replace(',', '.')) * mult)) : v; if (!reais.has(v) && !reais.has(cheio) && !temWeb) naoConferidos.add(`R$ ${m[1]}${m[2] ?? ''}`); }
  }
  const lista = [...naoConferidos].slice(0, 6);
  if (lista.length) {
    const aviso = `⚠️ **Confira antes de usar:** não consegui confirmar no texto oficial: ${lista.join('; ')}.`;
    const fim = texto.search(/\n+📌 Para mais detalhes/); texto = fim > 0 ? `${texto.slice(0, fim)}\n\n${aviso}${texto.slice(fim)}` : `${texto}\n\n${aviso}`;
  }
  const temFonte = c.achados.length > 0 || temWeb;
  return { texto, naoConferidos: lista, confirmados: [...confirmados], confianca: lista.length > 2 || !temFonte ? 'baixa' : lista.length || !confirmados.size ? 'media' : 'alta' };
}
