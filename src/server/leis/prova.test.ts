import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { PROVA, TODAS_AS_PROVAS } from '../../data/provaLeis';
import { decidirPronta } from '../consultor/economia';
import { BaseDeLeis } from './base';
import { dadoQueFalta, ehPerguntaDeLei } from './pergunta';
import { amostraDoDia, faltouNaResposta, provaDaBusca, rodarProva } from './prova';

const base = await new BaseDeLeis().abrir(path.resolve('dados/leis/partida')); const g = { tipo: 'pasta' as const, ler: async () => null, gravar: async () => undefined };
test('amostra rotativa: poucas por dia, muda todo dia e passa por todas as perguntas', () => {
  const vistas = new Set<string>(); for (let i = 0; i < Math.ceil(TODAS_AS_PROVAS.length / 5) + 1; i++) for (const p of amostraDoDia(new Date(Date.UTC(2026, 11, 24 + i)).toISOString().slice(0, 10))) vistas.add(p.id);
  assert.equal(vistas.size, TODAS_AS_PROVAS.length); assert.equal(new Set(TODAS_AS_PROVAS.map((p) => p.id)).size, vistas.size);
});
test('conferência da resposta aceita a forma curta do valor e aponta o que faltou', () => {
  const p = PROVA.find((x) => x.id === 'sn-01')!; assert.deepEqual(faltouNaResposta(p, 'Até R$ 4,8 milhões por ano.'), []); assert.deepEqual(faltouNaResposta(p, 'Até **R$ 4.800.000,00**'), []); assert.equal(faltouNaResposta(p, 'Até R$ 3,6 milhões').length, 1);
  const plr = PROVA.find((x) => x.id === 'dp-43')!; assert.deepEqual(faltouNaResposta(plr, 'No máximo duas vezes no ano.'), []); assert.deepEqual(faltouNaResposta(plr, 'Até 2 (duas) vezes.'), []); assert.equal(faltouNaResposta(plr, 'Até três vezes.').length, 1);
});
test('prova roda sem IA (só a busca) e com IA separa acerto, revisão e não testada', async () => {
  assert.ok(provaDaBusca(base).acertos >= 200); const so = await rodarProva({ base, guarda: g, hoje: '2026-12-24' }); assert.equal(so.amostra, undefined);
  let i = 0; const r = await rodarProva({ base, guarda: g, hoje: '2026-12-24', responder: async (p) => { i++; if (i === 1) throw new Error('fora'); return { reply: i === 2 ? 'não sei' : p.chaves.map((c) => c[0]).join(' '), origem: 'ia', custo: { modelo: 'x', dolar: 0.01, pesquisa: 0, entrada: 1, saida: 1 } } as any; } });
  assert.deepEqual([r.amostra!.total, r.amostra!.naoTestadas, r.amostra!.revisar.length, r.amostra!.acertos], [5, 1, 1, 3]);
});
test('o banco inteiro: é visto como pergunta de lei, não recebe pergunta de volta à toa e a resposta pronta, quando há, é a certa', () => {
  const erros: string[] = [];
  for (const p of TODAS_AS_PROVAS) {
    if (!ehPerguntaDeLei(p.q)) erros.push(`${p.id}: não vista como de lei`); const f = dadoQueFalta(p.q); if (f) erros.push(`${p.id}: perguntou ${f.falta}`);
    const d = decidirPronta({ pergunta: p.q, sistema: 'fiscoia' }); if (d.tipo === 'pronta') { const x = faltouNaResposta(p, d.resposta.resposta); if (x.length) erros.push(`${p.id}: pronta ${d.pronta.id} sem ${x.join('; ')}`); }
  }
  assert.deepEqual(erros, []);
});
