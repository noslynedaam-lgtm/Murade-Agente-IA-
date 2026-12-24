import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { contasAtivas } from './contas';
import { criarGuarda } from './guarda';

test('banco ligado sozinho NÃO muda o login; só a chave própria com banco liga as contas do Agente', () => {
  const antes = { d: process.env.DATABASE_URL, c: process.env.AGENTE_CONTAS_PROPRIAS };
  try {
    delete process.env.DATABASE_URL; delete process.env.AGENTE_CONTAS_PROPRIAS; assert.equal(contasAtivas(), false);
    process.env.DATABASE_URL = 'postgres://localhost/x'; assert.equal(contasAtivas(), false);
    process.env.AGENTE_CONTAS_PROPRIAS = 'sim'; assert.equal(contasAtivas(), false);
    process.env.AGENTE_CONTAS_PROPRIAS = 'ligada'; assert.equal(contasAtivas(), true);
    delete process.env.DATABASE_URL; assert.equal(contasAtivas(), false);
  } finally { for (const [k, v] of [['DATABASE_URL', antes.d], ['AGENTE_CONTAS_PROPRIAS', antes.c]] as const) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});
test('sem banco guarda na pasta; com banco fora do ar cai para a pasta sem quebrar', async () => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'guarda-'));
  const g = criarGuarda({ AGENTE_PASTA_DADOS: pasta }); assert.equal(g.tipo, 'pasta'); assert.equal(await g.ler('leis:clt'), null);
  await g.gravar('leis:clt', Buffer.from('texto')); assert.equal((await g.ler('leis:clt'))?.toString(), 'texto');
  const b = criarGuarda({ AGENTE_PASTA_DADOS: pasta, DATABASE_URL: 'postgres://u:s@127.0.0.1:1/nada' }); assert.equal(b.tipo, 'postgres'); assert.equal((await b.ler('leis:clt'))?.toString(), 'texto');
  await b.gravar('../../fora', Buffer.from('x')); assert.equal((await b.ler('../../fora'))?.toString(), 'x'); assert.ok(!fs.existsSync(path.join(pasta, '../../fora')));
  fs.rmSync(pasta, { recursive: true });
});
test('ninguém lê a variável com nome errado', () => {
  const pastas = ['src', 'scripts']; const andar = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? andar(`${d}/${e.name}`) : [`${d}/${e.name}`]));
  for (const f of ['server.ts', ...pastas.flatMap(andar)]) if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) assert.ok(!fs.readFileSync(f, 'utf8').includes('TADA' + 'BASE'), f);
});
