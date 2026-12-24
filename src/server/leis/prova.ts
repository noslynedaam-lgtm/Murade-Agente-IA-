// Prova no servidor: todo dia confere a BUSCA inteira (sem gastar) e uma amostra rotativa de respostas com a IA real (poucas, para não gastar).
import { PROVA, PROVA_NOVA, type PerguntaProva } from '../../data/provaLeis';
import type { Guarda } from '../guarda';
import type { BaseDeLeis } from './base';
import type { RespostaDeLei } from './responder';

export const AMOSTRA_POR_DIA = 5;
export type ResultadoProva = { quando: string; busca: { total: number; acertos: number; fora: string[] }; amostra?: { total: number; acertos: number; naoTestadas: number; revisar: { id: string; pergunta: string; faltou: string }[]; dolar: number } };
const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\*/g, '').replace(/\s+/g, ' ');
const numero = (s: string) => n(s).replace(/r\$ /g, 'r$');

export function provaDaBusca(base: BaseDeLeis): ResultadoProva['busca'] {
  const todas = [...PROVA, ...PROVA_NOVA]; const fora = todas.filter((p) => !base.buscar(p.q, { max: 5, area: p.area }).achados.some((x) => p.espera.some((e) => e === `${x.norma}:${x.artigo}` || (e.startsWith('pronta:') && x.norma.startsWith(e)))));
  return { total: todas.length, acertos: todas.length - fora.length, fora: fora.map((p) => p.id) };
}
/** Amostra do dia: anda pela lista inteira e recomeça (150 + 40 perguntas = volta completa em 38 dias). */
export function amostraDoDia(hoje: string, qtd = AMOSTRA_POR_DIA): PerguntaProva[] { const t = [...PROVA, ...PROVA_NOVA]; const d = Math.floor(Date.parse(hoje) / 86_400_000); return Array.from({ length: qtd }, (_, i) => t[(d * qtd + i) % t.length]); }
/** Resposta certa: traz a chave (ou a forma curta dela, como "4,8 milhões"). O que faltar vai para REVISÃO humana, não é dado como erro certo. */
export function faltouNaResposta(p: PerguntaProva, resposta: string): string[] {
  const r = numero(resposta); const formas = (c: string) => { const x = numero(c); const m = /^(\d+)\.(\d)00\.000,00$/.exec(c); return [x, x.replace(/ \([^)]*\)/g, ''), x.replace(/,00$/, ''), ...(m ? [`${m[1]},${m[2]} milh`] : [])]; };
  return p.chaves.filter((g) => !g.some((c) => formas(c).some((f) => r.includes(f)))).map((g) => g.join(' | '));
}
export async function rodarProva(o: { base: BaseDeLeis; guarda: Guarda; responder?: (p: PerguntaProva) => Promise<RespostaDeLei | null>; hoje: string }): Promise<ResultadoProva> {
  const r: ResultadoProva = { quando: new Date().toISOString(), busca: provaDaBusca(o.base) };
  if (o.responder) {
    const a = { total: 0, acertos: 0, naoTestadas: 0, revisar: [] as { id: string; pergunta: string; faltou: string }[], dolar: 0 };
    for (const p of amostraDoDia(o.hoje)) { a.total++; const x = await o.responder(p).catch(() => null); if (!x || x.origem === 'busca') { a.naoTestadas++; continue; } a.dolar += x.custo?.dolar ?? 0; const f = faltouNaResposta(p, x.reply); if (f.length) a.revisar.push({ id: p.id, pergunta: p.q, faltou: f.join('; ') }); else a.acertos++; }
    r.amostra = a;
  }
  await o.guarda.gravar('leis:prova', Buffer.from(JSON.stringify(r))); console.log(`[leis] prova: busca ${r.busca.acertos}/${r.busca.total}${r.amostra ? `; amostra com IA ${r.amostra.acertos}/${r.amostra.total}, ${r.amostra.revisar.length} para revisar, US$ ${r.amostra.dolar.toFixed(4)}` : ''}`); return r;
}
