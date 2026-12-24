/**
 * Gera a partida da base de leis (dados/leis): textos oficiais guardados em r2-gestao/docs/legislacao, separados por artigo e comprimidos.
 *   mkdir -p /tmp/lte && tar xzf <legislacao>/GO_LTE/LTE_GO_versao_15-12-2026_texto.tgz -C /tmp/lte
 *   npx tsx scripts/leis/gerar-base.ts <legislacao> /tmp/lte/lte_txt
 * Nada é reescrito: redação antiga e texto revogado ficam fora, o resto é só cortado por artigo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { NORMAS } from '../../src/server/leis/catalogo';
import { gravarArquivos, montar, type DocIndice } from '../../src/server/leis/indice';
import { paragrafosDoTexto, separar, type Trecho } from '../../src/server/leis/separar';

const [, , LEG, GO] = process.argv; if (!LEG || !GO) throw new Error('Uso: gerar-base.ts <pasta legislacao> <pasta lte_txt>');
const LINK_GO = 'https://appasp.economia.go.gov.br/legislacao/arquivos/';
const entradas: { doc: DocIndice; trechos: Trecho[] }[] = []; const usados = new Set<string>(); const resumo: string[] = [];
for (const n of NORMAS) {
  if (!n.partida) continue;
  const doGo = n.partida.arquivo.startsWith('GO_LTE/'); const rel = n.partida.arquivo.replace(/^GO_LTE\//, '');
  const arq = doGo ? path.join(GO, rel) : path.join(LEG, rel); if (doGo) usados.add(rel);
  const s = separar(paragrafosDoTexto(fs.readFileSync(arq, 'utf8'), n.estilo), n.estilo);
  if (s.artigos < n.minimo) throw new Error(`${n.id}: só ${s.artigos} artigos (mínimo ${n.minimo})`);
  entradas.push({ doc: { n: n.id, t: n.titulo, l: n.link, e: n.partida.lidoEm, p: n.peso, r: n.area, s: n.assunto, k: 'norma' }, trechos: s.trechos });
  resumo.push(`${n.id}\t${s.artigos} artigos\t${s.trechos.length} trechos`);
}
const PASTAS = ['Rcte', 'cte', 'constituicao', 'Leis_Complementares', 'Leis', 'Decretos', 'Secretario/IN', 'Secretario/IN_CONJUNTA', 'Superintendencia/SAT/IN', 'Superintendencia/SAT/Parecer_Normativo', 'Superintendencia/SGAF/Parecer_Normativo', 'Superintendencia/SGAF/IN', 'Produzir', 'Fomentar', 'Cat/Sumula'];
const FORA = /MODELOS|taxas_valores_anteriores|HISTORICO_ALTERACOES|CFOP_vigencia_01_01_(03|22)|ANEXO_04_ CFOP|ECF_(REVOGADO|01_09)|_compilado|atualizador|Pauta|PAUTA|_ANEXOS\/|header/;
const TITULOS: [RegExp, string][] = [[/^constituicao/, 'Constituição do Estado de Goiás'], [/^Rcte\/Anexos\/ANEXO_0?(\d+)_([AB]_)?(.*)/, 'RCTE-GO, Anexo $1$2: $3'], [/^cte\/ANEXOS\/ANEXO_0?(\d+)_(.*)/, 'CTE-GO, Anexo $1: $2'], [/Leis_Complementares\/\D*0*(\d+)/, 'Lei Complementar GO $1'], [/(?:^|\/)Leis\/L_0*(\d+)/, 'Lei GO $1'], [/Decretos?\/D_0*(\d+)/, 'Decreto GO $1'], [/Parecer_Normativo\/(.*)/, 'Parecer Normativo GO $1'], [/SAT\/IN\/IN_0*(\d+)_(\d+)/, 'IN $1/$2-SAT (SEFAZ-GO)'], [/SGAF\/IN\/IN_0*(\d+)_(\d+)/, 'IN $1/$2-SGAF (SEFAZ-GO)'], [/IN_CONJUNTA\/(.*)/, 'IN Conjunta GO $1'], [/IN_0*(\d+)_(\d+)/, 'IN $1/$2-GSE (SEFAZ-GO)'], [/Sumula\/(.*)/, 'Súmula do CAT-GO $1']];
const titulo = (rel: string) => { const b = rel.replace(/\.txt$/, ''); for (const [r, t] of TITULOS) { const m = r.exec(b); if (m) return t.replace(/\$(\d)/g, (_x, i) => (m[+i] ?? '').replace(/_/g, ' ')).replace(/\s+/g, ' ').trim(); } return path.basename(b).replace(/_/g, ' '); };
const andar = (d: string): string[] => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => e.isDirectory() ? andar(path.join(d, e.name)) : e.name.endsWith('.txt') ? [path.join(d, e.name)] : []) : [];
let pulados = 0;
for (const pasta of PASTAS) for (const f of andar(path.join(GO, pasta))) {
  const rel = path.relative(GO, f); if (FORA.test(rel) || usados.has(rel)) continue; usados.add(rel);
  const ps = paragrafosDoTexto(fs.readFileSync(f, 'utf8'), 'go');
  const em = ps.slice(0, 40).find((p) => /^(altera|disp[oõ]e|institui|introduz|estabelece|aprova|regulamenta|concede|cria|prorroga|fixa|disciplina|revoga|acrescenta|autoriza|define|modifica|promove|trata|reduz|isenta)/i.test(p) && p.length > 25) ?? '';
  // Ato antigo que só altera o RCTE/CTE: o texto dele já está dentro do consolidado (fora, para não responder com redação velha).
  const num = +(/(?:D|L)_0*(\d+)/.exec(rel)?.[1] ?? 0);
  if (/^altera/i.test(em) && ((/^Decretos/.test(rel) && /4\.?852/.test(em) && num < 10800) || (/^Leis\//.test(rel) && /11\.?651/.test(em) && num < 23000))) { pulados++; continue; }
  const s = separar(ps, 'go'); if (!s.trechos.length) continue;
  const morto = ps.slice(0, 15).some((x) => /^\(?REVOGAD[OA] (A PARTIR|PEL|EM|DESDE|TACITAMENTE)/i.test(x));
  const p = (morto ? 0.2 : 1) * ( /^(Rcte|cte)\/A/i.test(rel) ? (/ANEXO_(05_B|04|02|03|06)/.test(rel) ? 0.7 : 1.05) : /^Secretario\/IN/.test(rel) ? (/_(202[3-6])\.txt/.test(rel) ? 0.95 : 0.8) : /^(Produzir|Fomentar|constituicao)/.test(rel) ? 0.7 : /^Leis|^Decretos/.test(rel) ? (num > (rel[0] === 'L' ? 22000 : 10000) ? 0.85 : 0.72) : 0.75);
  entradas.push({ doc: { n: `go:${rel.replace(/\.txt$/, '')}`, t: `${morto ? '[REVOGADO] ' : ''}${titulo(rel)}${em ? `: ${em.slice(0, 150)}${em.length > 150 ? '…' : ''}` : ''}`, l: LINK_GO + encodeURI(rel.replace(/\.txt$/, '.htm')), e: '2026-12-15', p, r: 'fiscal', s: 'goias', k: 'norma' }, trechos: s.trechos });
}
fs.mkdirSync('dados/leis', { recursive: true });
const m = await montar(entradas, 'Partida: federais lidas nos sites oficiais em 19/12/2026; Goiás no pacote oficial da SEFAZ-GO de 15/12/2026');
gravarArquivos(m, 'dados/leis/partida');
console.log(resumo.join('\n')); console.log(`${entradas.length} documentos (${pulados} atos só alteradores antigos fora), ${m.cab.n} trechos, ${m.cab.termos} palavras; índice ${(fs.statSync('dados/leis/partida-indice.bin.gz').size / 1e6).toFixed(1)} MB, textos ${(fs.statSync('dados/leis/partida-textos.bin').size / 1e6).toFixed(1)} MB`);
