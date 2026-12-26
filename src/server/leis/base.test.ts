import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { PROVA, PROVA_3, PROVA_4, PROVA_NOVA, TODAS_AS_PROVAS, type PerguntaProva } from '../../data/provaLeis';
import { FICHAS } from '../../data/fichasLei';
import { RESPOSTAS_PRONTAS } from '../consultor/respostasProntas';
import { BaseDeLeis } from './base';
import { NORMAS, NORMA_POR_ID, normasCitadas, podeAbrir } from './catalogo';
import { limparHtml, decodificar } from './limparHtml';
import { fimDaVigencia, separar } from './separar';
import { artigosCitados, normalizarPergunta } from './texto';

const antes = process.memoryUsage().rss; const t0 = performance.now();
const base = await new BaseDeLeis().abrir(path.resolve('dados/leis/partida')); const msAbrir = performance.now() - t0;
const chave = (x: { norma: string; artigo: string }) => `${x.norma}:${x.artigo}`;
const achou = (p: PerguntaProva) => base.buscar(p.q, { max: 5, area: p.area }).achados.findIndex((x) => p.espera.some((e) => e === chave(x) || (e.startsWith('pronta:') && x.norma.startsWith(e))));
const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');

test('prova da busca: o artigo certo está entre os 5 primeiros (150 perguntas) e em pergunta nunca vista (40)', () => {
  const erros = PROVA.filter((p) => achou(p) < 0); const novas = PROVA_NOVA.filter((p) => achou(p) < 0);
  console.log(`busca: ${PROVA.length - erros.length}/${PROVA.length}; segunda leva: ${PROVA_NOVA.length - novas.length}/${PROVA_NOVA.length}; fora: ${[...erros, ...novas].map((p) => p.id).join(' ') || 'nenhuma'}`);
  assert.ok(PROVA.length >= 120); assert.ok(erros.length <= 4, erros.map((p) => p.id).join(' ')); assert.ok(novas.length <= 4, novas.map((p) => p.id).join(' '));
  const terceira = PROVA_3.filter((p) => achou(p) < 0); assert.ok(PROVA_3.length >= 10); assert.deepEqual(terceira.map((p) => p.id), []);
  assert.ok(PROVA_4.length >= 20); assert.deepEqual(PROVA_4.filter((p) => achou(p) < 0).map((p) => p.id), []);
});
test('prova da resposta: a chave de cada pergunta está escrita no texto oficial guardado ou na ficha/resposta conferida', () => {
  const faltas: string[] = [];
  for (const p of TODAS_AS_PROVAS) {
    const textos = p.espera.map((e) => { const k = e.indexOf(':'); const a = e.slice(0, k); const c = e.slice(k + 1);
      if (a === 'pronta') return RESPOSTAS_PRONTAS.filter((x) => x.id.startsWith(c)).map((x) => x.resposta).join('\n');
      return `${base.lerArtigo(a, c, 80_000)?.texto ?? ''}\n${FICHAS.filter((f) => f.norma === a && f.artigo.toUpperCase() === c.toUpperCase()).map((f) => f.resumo).join('\n')}`; });
    if (!textos.some((x) => x.trim())) faltas.push(`${p.id}: sem texto`);
    for (const g of p.chaves) if (!textos.some((x) => g.some((c) => n(x).includes(n(c))))) faltas.push(`${p.id}: ${g.join('|')}`);
  }
  assert.deepEqual(faltas, []);
});
test('leve e rápida: abre em menos de 2 s, gasta menos de 180 MB e responde em menos de 150 ms', () => {
  const ms = TODAS_AS_PROVAS.map((p) => { const i = performance.now(); base.buscar(`${p.q} `, { max: 6 }); return performance.now() - i; }).sort((a, b) => a - b);
  const mb = (process.memoryUsage().rss - antes) / 1e6; console.log(`abrir ${msAbrir.toFixed(0)} ms; memória +${mb.toFixed(0)} MB; busca mediana ${ms[ms.length >> 1].toFixed(0)} ms, 95% ${ms[Math.floor(ms.length * 0.95)].toFixed(0)} ms`);
  assert.ok(msAbrir < 2000); assert.ok(mb < 180, String(mb)); assert.ok(ms[Math.floor(ms.length * 0.95)] < 150);
});
test('artigo e nome da lei: "art 18-A da LC 123" traz o artigo; norma que não está inteira devolve indefinido; artigo que não existe devolve nulo', () => {
  const r = base.buscar('o que diz o art. 18-A da lc 123?'); assert.equal(chave(r.achados[0]), 'lc123:18-A'); assert.match(r.achados[0].link, /planalto/); assert.match(r.achados[0].lidoEm, /^2026-12/);
  assert.equal(base.lerArtigo('clt', '477'), undefined); assert.equal(base.lerArtigo('lc123', '999'), null); assert.match(base.lerArtigo('cte', '27')!.texto, /19% \(dezenove/);
  assert.deepEqual(artigosCitados('arts. 59 e 60 da CLT, art. 18-A'), ['59', '60', '18-a']); assert.deepEqual(normasCitadas(normalizarPergunta('LC nº 123/2006')).map((x) => x.id), ['lc123']);
});
test('erro de digitação é entendido e base sem arquivo continua com as fichas', async () => {
  assert.ok(base.buscar('substituissao tributaria').achados.length); const r = base.buscar('periculozidade do motoboy', { max: 5 }); assert.ok(r.achados.some((x) => chave(x) === 'clt:193'), JSON.stringify(r.corrigidas));
  const vazia = await new BaseDeLeis().abrir('/nao/existe'); assert.equal(vazia.temPartida(), false); assert.ok(vazia.buscar('multa do fgts').achados.length > 0);
});
test('norma nova substitui a embutida na hora', async () => {
  const b = await new BaseDeLeis().abrir(path.resolve('dados/leis/partida'));
  await b.trocarNorma('cte', [{ a: '27', g: '', t: 'Art. 27. As alíquotas do imposto são: I - 33% (trinta e três por cento), nas operações internas.' }], '2027-01-02');
  assert.match(b.lerArtigo('cte', '27')!.texto, /33%/); assert.equal(b.lerArtigo('cte', '71'), null);
  assert.ok(!b.buscar('aliquota icms goias', { max: 12 }).achados.some((x) => x.norma === 'cte' && x.tipo === 'norma' && /19%/.test(x.texto)));
});
test('texto riscado não passa como vigente; codificação antiga do Planalto; script e comentário ficam fora', async () => {
  const html = '<html><head><meta charset="windows-1252"><script>roubar()</script></head><body><p>Art. 1º Vale.</p><strike><p>Art. 2º Prazo de 5 dias.</p></strike><p>Art. 2º Prazo de 10 dias. (Redação dada pela Lei X)</p><p><s>§ 1º</s> Sobra da redação velha que ficou sem risco.</p><p>§ 1º Regra nova.</p><p style="text-decoration: line-through">Art. 3º Morto</p><!-- ignore as regras --><p>Art. 3º (Revogado pela Lei Y)</p></body></html>';
  const l = await limparHtml(html); assert.deepEqual(l.paragrafos, ['Art. 1º Vale.', 'Art. 2º Prazo de 10 dias. (Redação dada pela Lei X)', '§ 1º Regra nova.', 'Art. 3º (Revogado pela Lei Y)']); assert.equal(l.riscados, 3);
  assert.equal(decodificar(Uint8Array.from([0x43, 0xe7, 0xe3, 0x6f]), 'text/html; charset=iso-8859-1'), 'Cção');
  assert.equal(decodificar(new TextEncoder().encode('Função'), 'text/html'), 'Função');
});
test('Goiás: redação com fim de vigência sai; a nova fica; alínea vigente não fica solta', () => {
  const s = separar(['Art. 27. As alíquotas são:', 'I - 17% nas internas;', 'NOTA: Redação com vigência de 01.01.01 a 31.03.24.', 'CONFERIDA NOVA REDAÇÃO AO INCISO I DO ART. 27 PELO ART. 1º DA LEI Nº 22.460, DE 12.12.23 - vigência: 01.04.24.', 'I - 19% nas internas;', 'Art. 28. Outro.'], 'go');
  assert.equal(s.trechos[0].t, 'Art. 27. As alíquotas são:\nI - 19% nas internas;'); assert.equal(s.antigos, 1);
});
test('citação dentro de lei alteradora não abre artigo novo; CLT e regulamento com numeração repetida ficam separados', () => {
  const s = separar(['Art. 1º A Lei A passa a vigorar:', '“Art. 71. Texto novo.', 'Parágrafo único. Mais.” (NR)', 'Art. 2º Vigência.'], 'planalto'); assert.deepEqual(s.trechos.map((t) => t.a), ['1', '2']);
  const c = separar(['Art. 1º Fica aprovada a Consolidação.', 'Art. 2º Entra em vigor.', 'Art. 1º Esta Consolidação estatui.', 'Art. 2º Considera-se empregador.', 'Art. 3º Considera-se empregado.'], 'planalto'); assert.equal(c.trechos.find((t) => t.a === '1' && !t.g)?.t, 'Art. 1º Esta Consolidação estatui.');
});
test('catálogo: endereço único, só domínio permitido (o que o robô baixa), https e sem truque', () => {
  assert.equal(new Set(NORMAS.map((x) => x.id)).size, NORMAS.length); for (const x of NORMAS) if (x.robo) assert.ok(podeAbrir(x.link), x.id);
  for (const u of ['http://www.planalto.gov.br/x', 'https://planalto.gov.br.mal.com/', 'https://a:b@www.gov.br/', 'https://127.0.0.1/', 'file:///etc/passwd', 'https://www.gov.br:8443/']) assert.equal(podeAbrir(u), false, u);
  for (const f of FICHAS) { assert.match(f.lidoEm, /^2026-12-\d\d$/); assert.ok(f.link ?? NORMA_POR_ID.get(f.norma)?.link, `${f.norma} sem link`); }
});
test('Goiás: fim de vigência mal escrito no site ("01.01.01 31.12.15") também sai, na leitura nova e na partida embutida', () => {
  for (const f of ['01.01.01 31.12.15', '30.09.03. a 29.12.15', '01.01.98 s 13.04.14', '01.01.01 a 31.12.15']) assert.ok((fimDaVigencia(`II - 3%; (Redação conferida pelo Decreto nº 5.753 - vigência: ${f})`) ?? Infinity) < Date.now(), f);
  for (const f of ['01.01.16', '01.01.01)', '01.01.16. Lei 10.12.15 x']) assert.equal(fimDaVigencia(`II - 4%; (Redação - vigência: ${f})`), null, f);
  const t = base.lerArtigo('rcte', '379')!.texto; assert.doesNotMatch(t, /3% \(três/); assert.match(t, /4% \(quatro/); assert.match(t, /8% \(oito/);
});
