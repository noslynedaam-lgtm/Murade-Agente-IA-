// O sistema se chama Rumvex (decisão do dono, 24/12/2026). Falha se sobrar "Murad(e) Fisco IA/Fiscal/DP/Contábil/Agente IA"
// em texto visível. A assistente continua "Murad"; "Murad Contabilidade" e "Murad Gestão" não são este sistema.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const ler = (f: string) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const PASTAS = ['src', 'public', 'murade-agente-ia'];
const SOLTOS = ['server.ts', 'index.html', 'metadata.json', 'docs/CONSULTOR.md'];
const NOME_ANTIGO = /(?<![A-Za-z0-9_@.-])murade?(?:\s|&nbsp;|<[^>]{1,60}>)+(?:fiscal|fisco\s*ia|agente\s*ia|dp|cont[aá]bil|departamento\s+pessoal)(?![\wÀ-ú])/gi;
// "Painel Murad", "o Murad não...", "Módulos Murad": o sistema chamado só de Murad.
const SO_MURAD = /(?:painel|m[oó]dulos|portal|ambiente|central|diretoria|planos|sistemas?|administrado por|master|\bo|\bpelo|\bdo|\bao|\bno)\s+murade?(?![\w-]|\s+(?:contabilidade|assessoria|gest[aã]o))/gi;
// Trechos permitidos, com o motivo.
const TRECHOS_OK: Array<{ re: RegExp; motivo: string }> = [
  { re: /Você é a \$\{NOME_ASSISTENTE\}, consultora do sistema (?:Rumvex )?Agente IA/, motivo: 'nome da assistente' },
  { re: /se a pessoa disser "Murad Fiscal", "Murad DP" ou "Murad Contábil", entenda Rumvex/, motivo: 'instrução para a assistente entender o nome antigo' },
  { re: /O sistema se chamava Murad até dezembro\/2026/, motivo: 'idem' },
];

function arquivos(pasta: string): string[] {
  return fs.readdirSync(path.join(RAIZ, pasta), { withFileTypes: true }).flatMap((e) => {
    const f = `${pasta}/${e.name}`;
    return e.isDirectory() ? arquivos(f) : [f];
  });
}
const semComentario = (f: string, linha: string) => {
  if (/\.(md|json|webmanifest)$/.test(f)) return linha;
  if (/^\s*(\/\/|\*(?!\*)|\/\*|\{\/\*|<!--)/.test(linha)) return '';
  return linha.replace(/(^|[\s;,{}()])\/\/\s.*$/, '$1').replace(/\{?\/\*.*?\*\/\}?/g, '');
};

test('não sobrou o nome antigo do sistema em texto visível', () => {
  const sobras: string[] = [];
  for (const f of [...PASTAS.flatMap(arquivos), ...SOLTOS]) {
    if (!/\.(tsx?|jsx?|html|css|json|webmanifest|md)$/.test(f) || /\.test\.tsx?$/.test(f)) continue;
    ler(f).split('\n').forEach((l, i) => {
      let t = semComentario(f, l);
      for (const ok of TRECHOS_OK) t = t.replace(new RegExp(ok.re.source, 'g'), '');
      for (const re of [NOME_ANTIGO, SO_MURAD]) for (const m of t.matchAll(re)) sobras.push(`${f}:${i + 1}: ${t.slice(Math.max(0, m.index! - 40), m.index! + 60).trim()}`);
    });
  }
  assert.deepEqual(sobras, []);
});

test('nome e ícones novos no aplicativo, com o mesmo scope e start_url', () => {
  const m = JSON.parse(ler('public/manifest.webmanifest'));
  assert.equal(m.name, 'Rumvex Agente IA'); assert.equal(m.short_name, 'Agente IA');
  assert.deepEqual([m.id, m.scope, m.start_url], [undefined, '/', '/']);
  for (const i of m.icons) assert.ok(fs.existsSync(path.join(RAIZ, 'public', i.src.split('?')[0])), i.src);
  assert.match(ler('index.html'), /<title>Rumvex Agente IA/);
  for (const f of ['simbolo-rumvex.png', 'logo-rumvex-fundo-escuro.png']) assert.ok(fs.statSync(path.join(RAIZ, 'public', f)).size > 1000, f);
  assert.match(ler('src/components/Header.tsx'), /simbolo-rumvex\.png/);
  assert.match(ler('src/components/AcessoGate.tsx'), /logo-rumvex-fundo-escuro\.png/);
});

test('a assistente usa o nome de marca.ts e o contrato do Consultor com os outros sistemas não mudou', async () => {
  assert.match(ler('server.ts'), /Você é a \$\{NOME_ASSISTENTE\}, consultora do sistema (?:Rumvex )?Agente IA/);
  assert.match(ler('src/components/ChamadaPorVozAgente.tsx'), /NOMES_CHAMADA = \['agente', \.\.\.VOCATIVOS_DO_NOME/);
  assert.match(ler('src/server/consultor/rotas.ts'), /x-murade-consultor-token/);
  const { MENSAGEM_NAO_LIBERADO } = await import('../../src/server/consultor/liberacao');
  assert.equal(MENSAGEM_NAO_LIBERADO, 'O Consultor Vex completo é um adicional. Fale com o seu fornecedor para liberar.');
});

// ===== Etapa 2 (dono, 24/12/2026: "não pode ter vestígio nenhum do Murad") =====
/** Onde a palavra Murad ainda pode aparecer num texto do código, e por quê. Lista curta de propósito. */
const PODE_FICAR: Array<{ re: RegExp; motivo: string }> = [
  { re: /MURAD (?:Contabilidade|Assessoria|DP e Contabilidade)/i, motivo: 'nome do escritório (razão social), não do sistema' },
  { re: /(?:chamar você de|sistema se chamava) Murad\b|"Murad (?:Fiscal|DP|Contábil)"/, motivo: 'instrução para a assistente entender quem usa o nome antigo' },
];
const ARQUIVOS_DO_NOME = /src\/utils\/(marca|vozNaturalPtBr)\.ts$/; // o nome da assistente mora em marca.ts; vozNaturalPtBr ensina a pronúncia

test('a palavra Murad não sobra solta: o nome da assistente vem só de NOME_ASSISTENTE', () => {
  const sobras: string[] = []; const usadas = new Set<number>();
  for (const f of [...arquivos('src'), 'server.ts']) {
    if (!/\.tsx?$/.test(f) || /\.test\./.test(f) || ARQUIVOS_DO_NOME.test(f)) continue;
    ler(f).split('\n').forEach((l, n) => {
      let t = semComentario(f, l);
      PODE_FICAR.forEach((e, i) => { const r = new RegExp(e.re.source, e.re.flags.includes('i') ? 'gi' : 'g'); if (r.test(t)) { usadas.add(i); t = t.replace(r, ''); } });
      const m = /(?<![\wÀ-ú/_.@-])(?:Murade?|MURADE?)(?![\wÀ-ú_-])/.exec(t);
      if (m) sobras.push(`${f}:${n + 1} ${t.slice(Math.max(0, m.index - 40), m.index + 40)}`);
    });
  }
  assert.deepEqual(sobras, []);
  assert.deepEqual(PODE_FICAR.filter((_, i) => !usadas.has(i)).map((e) => e.motivo), [], 'exceção que não serve mais: tire da lista');
});

test('Gestão pelo nome curto e arquivos baixados com o nome novo (dono, 24/12/2026: "não ficar nada para trás")', () => {
  assert.match(ler('src/server/consultor/rotas.ts'), /filename="consumo-rumvex-/);
});
