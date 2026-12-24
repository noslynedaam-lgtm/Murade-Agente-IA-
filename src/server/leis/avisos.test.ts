import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Guarda } from '../guarda';
import { AVISOS_CURADOS } from '../../data/avisosCurados';
import { acharVigencia, curadoDe, montarAvisos, nivelDe, niveisPorSistema, parecidos, ReservasDeAviso } from './avisos';
import { CANAIS, classificar, Novidades } from './novidades';
import { registrarRotasAvisos } from './rotasAvisos';
import { TITULOS_REAIS } from './titulosReais';

const memoria = (): Guarda => { const m = new Map<string, Buffer>(); return { tipo: 'pasta', ler: async (c) => m.get(c) ?? null, gravar: async (c, v) => { m.set(c, v); } }; };
const item = (titulo: string, data: string, canal = 'receita', extra: any = {}): any => ({ id: titulo.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30), titulo, link: `https://www.gov.br/${titulo.length}${data}`, fonte: canal, data, vista: data, ...classificar(titulo, CANAIS.find((c) => c.id === canal)!.padrao), ...extra });

test('títulos reais: só estes são urgentes; nada de urgente à toa', () => {
  assert.ok(TITULOS_REAIS.length >= 150); const urg = TITULOS_REAIS.map(([c, d, t]) => item(t, d, c)).filter((x) => nivelDe(x) === 'urgente').map((x) => x.titulo.slice(0, 40)).sort();
  assert.deepEqual(urg, ['Decreto nº 13.219, de 23.12.2026: Dispõe', 'Fim da escala 6x1: empregadores devem in', 'Indisponibilidade do sistema DCTFWeb', 'Suspenso o envio de eventos S-1200 da co']);
  for (const t of ['Prorrogados os prazos de vencimento do Simples e Simei em Tupanciretã/RS', 'MTE e DIEESE premiam pesquisas sobre o salário mínimo e lançam edição especial de revista científica', 'Prorrogada as inscrições para concurso de fotografia sobre o mundo do trabalho', 'Manutenção programada no ambiente de testes do eSocial (Produção Restrita)']) assert.equal(nivelDe(item(t, '2026-12-01', 'esocial')), 'comum', t);
});
test('urgente exige data em até 90 dias; sem data ou longe é importante; projeto não é lei', () => {
  const n = (t: string, d = '2026-12-10', e = {}) => nivelDe(item(t, d, 'receita', e));
  assert.equal(n('Receita prorroga prazo da EFD-Contribuições até 15 de janeiro'), 'urgente'); assert.equal(n('Receita prorroga prazo da EFD-Contribuições'), 'importante'); assert.equal(n('Receita prorroga prazo da EFD-Contribuições', '2026-12-10', { vigencia: '2027-02-10' }), 'urgente');
  assert.equal(n('Receita prorroga prazo da DIRBI até 30 de setembro de 2027'), 'importante'); assert.equal(n('Projeto prorroga prazo do imposto até 15 de janeiro'), 'importante'); assert.equal(n('Nova versão obrigatória da NF-e entra em vigor em 04/01/2027'), 'urgente');
});
test('data em que vale: ano que falta, virada do ano, data impossível, nada inventado', () => {
  assert.equal(acharVigencia('empregadores devem informar até 15 de janeiro', '', '2026-11-27'), '2027-01-15'); assert.equal(acharVigencia('x', 'O valor passa a valer a partir de 1º de março de 2027.', '2026-12-24'), '2027-03-01');
  assert.equal(acharVigencia('x', 'A partir de 31/02/2027 muda.', '2026-12-24'), null); assert.equal(acharVigencia('Novidade boa', 'Publicado em 24/12/2026 às 7h.', '2026-12-24'), null); assert.equal(acharVigencia('x', 'até 10/03/2019', '2026-12-24'), null);
});
test('primeiras notícias: Reforma urgente nos três; salário mínimo urgente no DP e importante nos outros; repetidas viram uma só', () => {
  const nov = new Novidades({ guarda: memoria(), agora: () => new Date('2026-12-24T15:00:00Z') }); nov.juntar(TITULOS_REAIS.map(([c, d, t]) => item(t, d, c)));
  const l = (s: any) => montarAvisos(nov.estado.itens, s, { hoje: '2026-12-24', desde: '2026-11-01', nomeFonte: (f) => f, nomeAssunto: (a) => a });
  for (const s of ['fiscal', 'dp', 'contabil']) { const a = l(s); assert.equal(a.find((x) => x.chave === 'reforma-marco-2027')!.nivel, 'urgente'); assert.equal(a.find((x) => x.chave === 'salario-minimo-2027')!.nivel, s === 'dp' ? 'urgente' : 'importante'); assert.equal(a.filter((x) => /adiamento|13\.219/i.test(x.titulo)).length, 0); assert.equal(new Set(a.map((x) => x.chave)).size, a.length); assert.ok(a.every((x) => x.link.startsWith('https://'))); }
  assert.deepEqual(l('fiscal').filter((x) => x.nivel === 'urgente').map((x) => x.chave), ['reforma-marco-2027']); assert.deepEqual(l('contabil').filter((x) => x.nivel === 'urgente').map((x) => x.chave), ['reforma-marco-2027']);
  assert.equal(l('dp').some((x) => /IPVA/.test(x.titulo)), false); assert.match(l('dp').find((x) => x.chave === 'salario-minimo-2027')!.oQueFazer.join(' '), /1\.743,00/);
  assert.ok(parecidos({ titulo: 'Receita Federal divulga documentação da nova API do PGDAS-D', data: '2026-12-17' }, { titulo: 'Receita Federal divulga documentação da nova API do PGDAS-D.', data: '2026-12-15' }));
});
test('"já está ajustado" só com confirmação da equipe', () => {
  const o = { hoje: '2026-12-24', desde: '2026-12-01', nomeFonte: (f: string) => f, nomeAssunto: (a: any) => a }; const c = AVISOS_CURADOS[0]; const ver = (s: any) => montarAvisos([], s, o).find((x) => x.chave === c.chave)!;
  assert.equal(ver('fiscal').situacaoNoSistema, 'conferindo'); assert.equal(ver('dp').situacaoNoSistema, null); const antes = c.ajustado;
  try { c.ajustado = { fiscal: { por: 'Equipe', em: '2026-12-30' } }; assert.equal(ver('fiscal').situacaoNoSistema, 'ajustado'); assert.equal(ver('contabil').situacaoNoSistema, 'conferindo'); } finally { c.ajustado = antes; }
  assert.equal(montarAvisos([item('Receita prorroga prazo da EFD-Contribuições até 15 de janeiro', '2026-12-20')], 'fiscal', o).find((x) => /EFD/.test(x.titulo))!.situacaoNoSistema, 'nao_conferido');
  for (const x of AVISOS_CURADOS) { assert.match(x.link, /^https:\/\/www\.(gov|planalto\.gov)\.br\//); assert.ok(x.conferidoEm && x.ate >= x.data && x.de <= x.data); }
  assert.equal(curadoDe({ titulo: 'Governo adia de novo a reforma tributária', link: 'x', data: '2027-02-10' }), undefined);
});
test('sistemas secundários recebem no máximo "importante"', () => { assert.deepEqual(niveisPorSistema(item('Indisponibilidade do sistema DCTFWeb', '2026-12-20', 'esocial')), { dp: 'urgente', fiscal: 'importante' }); });
test('um aviso por pessoa entre os três sistemas; se não chegou, devolve a vez', async () => {
  const g = memoria(); const r = new ReservasDeAviso(g); const p = 'a'.repeat(64); assert.deepEqual(await r.reservar('x-1', 'fiscal', [p]), [p]); assert.deepEqual(await r.reservar('x-1', 'dp', [p]), []); assert.deepEqual(await r.reservar('x-1', 'fiscal', [p]), [p]); assert.deepEqual(await r.reservar('x-2', 'dp', [p]), [p]);
  assert.deepEqual(await new ReservasDeAviso(g).reservar('x-1', 'contabil', [p]), []); await r.devolver('x-1', 'fiscal', [p]); assert.deepEqual(await r.reservar('x-1', 'dp', [p]), [p]);
});
test('rotas: só com a chave entre sistemas; por sistema e desde uma data; sem dado de pessoa', async () => {
  const app = express(); const nov = new Novidades({ guarda: memoria(), agora: () => new Date('2026-12-24T15:00:00Z') }); registrarRotasAvisos(app, { novidades: nov, guarda: memoria(), env: { MURADE_CONSULTOR_TOKEN: 'c'.repeat(32), MURADE_INTEGRATION_TOKEN: 'i'.repeat(32) } });
  const s = app.listen(0); const u = `http://127.0.0.1:${(s.address() as AddressInfo).port}/api/consultor/`; const c = { 'x-murade-consultor-token': 'c'.repeat(32) };
  try {
    assert.equal((await fetch(`${u}leis-novidades?sistema=dp`)).status, 401); assert.equal((await fetch(`${u}leis-novidades?sistema=dp`, { headers: { 'x-murade-consultor-token': 'i'.repeat(32) } })).status, 401); assert.equal((await fetch(`${u}leis-novidades?sistema=gestao`, { headers: c })).status, 400);
    const d: any = await (await fetch(`${u}leis-novidades?sistema=dp&desde=2026-12-20`, { headers: { authorization: `Bearer ${'i'.repeat(32)}` } })).json(); assert.equal(d.sucesso, true); assert.equal(d.ultimaLeitura, null); assert.ok(d.itens.length && d.itens.every((x: any) => x.data >= '2026-12-20')); assert.deepEqual(d.itens.filter((x: any) => x.nivel === 'urgente').map((x: any) => x.chave).sort(), ['reforma-marco-2027', 'salario-minimo-2027']);
    const post = (r: string, b: any) => fetch(`${u}leis-avisos/${r}`, { method: 'POST', headers: { ...c, 'content-type': 'application/json' }, body: JSON.stringify(b) }); const p = 'b'.repeat(64);
    assert.deepEqual((await (await post('reservar', { chave: 'reforma-marco-2027', sistema: 'dp', pessoas: [p] })).json()).liberadas, [p]); assert.deepEqual((await (await post('reservar', { chave: 'reforma-marco-2027', sistema: 'fiscal', pessoas: [p] })).json()).liberadas, []); assert.equal((await post('reservar', { chave: 'reforma-marco-2027', sistema: 'fiscal', pessoas: ['beny@x.com'] })).status, 400);
    assert.equal((await fetch(`${u}leis-avisos/reservar`, { method: 'POST' })).status, 401);
  } finally { s.close(); }
});
