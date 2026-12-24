import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { PROVA, PROVA_NOVA } from '../../data/provaLeis';
import { BaseDeLeis } from './base';
import { amostraDoDia, faltouNaResposta, provaDaBusca, rodarProva } from './prova';

const base = await new BaseDeLeis().abrir(path.resolve('dados/leis/partida')); const g = { tipo: 'pasta' as const, ler: async () => null, gravar: async () => undefined };
test('amostra rotativa: poucas por dia, muda todo dia e passa por todas as perguntas', () => {
  const vistas = new Set<string>(); for (let i = 0; i < 40; i++) for (const p of amostraDoDia(new Date(Date.UTC(2026, 11, 24 + i)).toISOString().slice(0, 10))) vistas.add(p.id);
  assert.equal(vistas.size, PROVA.length + PROVA_NOVA.length); assert.equal(new Set([...PROVA, ...PROVA_NOVA].map((p) => p.id)).size, vistas.size);
});
test('conferência da resposta aceita a forma curta do valor e aponta o que faltou', () => {
  const p = PROVA.find((x) => x.id === 'sn-01')!; assert.deepEqual(faltouNaResposta(p, 'Até R$ 4,8 milhões por ano.'), []); assert.deepEqual(faltouNaResposta(p, 'Até **R$ 4.800.000,00**'), []); assert.equal(faltouNaResposta(p, 'Até R$ 3,6 milhões').length, 1);
});
test('prova roda sem IA (só a busca) e com IA separa acerto, revisão e não testada', async () => {
  assert.ok(provaDaBusca(base).acertos >= 182); const so = await rodarProva({ base, guarda: g, hoje: '2026-12-24' }); assert.equal(so.amostra, undefined);
  let i = 0; const r = await rodarProva({ base, guarda: g, hoje: '2026-12-24', responder: async (p) => { i++; if (i === 1) throw new Error('fora'); return { reply: i === 2 ? 'não sei' : p.chaves.map((c) => c[0]).join(' '), origem: 'ia', custo: { modelo: 'x', dolar: 0.01, pesquisa: 0, entrada: 1, saida: 1 } } as any; } });
  assert.deepEqual([r.amostra!.total, r.amostra!.naoTestadas, r.amostra!.revisar.length, r.amostra!.acertos], [5, 1, 1, 3]);
});
