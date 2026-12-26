// Pedido do dono (26/12/2026): os ícones do celular e do computador são os antigos e não mudam. O "R" fica só dentro das telas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ICONES: Record<string, string> = {
  'public/apple-touch-icon.png': '475e63b701e75c299e41a6677a8fb8b862cb85d6c8811e301255c4ceed7f4468',
  'public/favicon-48.png': '469677ff4054f9cf71f590d9b8dd0da1dca5e9e3b328a4cf42f2838992dcad0f',
  'public/icone-app-192.png': '16896975d9672a8ce5de290b5f2d1df802b9d1489eb5d09d6d72fafb1f19bbc0',
  'public/icone-app-512.png': '36f5e28074b6d317e85b7b2dbc563fc27e0bae450b26f54e3414e2384089cc61',
};
test('os ícones do aplicativo são os originais, não o R', () => {
  for (const [arq, soma] of Object.entries(ICONES)) assert.equal(createHash('sha256').update(fs.readFileSync(path.join(RAIZ, arq))).digest('hex'), soma, `${arq} mudou: só com ordem do dono`);
});
