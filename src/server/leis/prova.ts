// Prova no servidor: todo dia confere a BUSCA inteira (sem gastar) e uma amostra rotativa de respostas com a IA real (poucas, para não gastar).
import { TODAS_AS_PROVAS, type PerguntaProva } from '../../data/provaLeis';
import type { Guarda } from '../guarda';
import type { BaseDeLeis } from './base';
import type { RespostaDeLei } from './responder';

export const AMOSTRA_POR_DIA = 5;
export type ResultadoProva = { quando: string; busca: { total: number; acertos: number; fora: string[] }; amostra?: { total: number; acertos: number; naoTestadas: number; revisar: { id: string; pergunta: string; faltou: string; respondeu?: string }[]; dolar: number } };
const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\*/g, '').replace(/\s+/g, ' ');
const numero = (s: string) => n(s).replace(/r\$ /g, 'r$');

const POR_EXTENSO: Record<string, string> = { uma: '1', duas: '2', dois: '2', tres: '3', quatro: '4', cinco: '5', seis: '6', sete: '7', oito: '8', nove: '9', dez: '10', onze: '11', doze: '12', quinze: '15', dezesseis: '16', dezoito: '18', vinte: '20', trinta: '30', noventa: '90' };
/** "18 (dezoito) meses" e "duas vezes" valem o mesmo que "18 meses" e "2 vezes": o texto original continua junto, para nada deixar de casar. */
const numeroPorExtenso = (r: string) => `${r} ¦ ${r.replace(/(\d) \([a-z ]+\)/g, '$1').replace(/\b[a-z]+\b/g, (x) => (Object.hasOwn(POR_EXTENSO, x) ? POR_EXTENSO[x] : x))}`;

export function provaDaBusca(base: BaseDeLeis): ResultadoProva['busca'] {
  const todas = TODAS_AS_PROVAS; const fora = todas.filter((p) => !base.buscar(p.q, { max: 5, area: p.area }).achados.some((x) => p.espera.some((e) => e === `${x.norma}:${x.artigo}` || (e.startsWith('pronta:') && x.norma.startsWith(e)))));
  return { total: todas.length, acertos: todas.length - fora.length, fora: fora.map((p) => p.id) };
}
/** Amostra do dia: anda pela lista inteira e recomeça (208 perguntas = volta completa em 42 dias). */
export function amostraDoDia(hoje: string, qtd = AMOSTRA_POR_DIA): PerguntaProva[] { const t = TODAS_AS_PROVAS; const d = Math.floor(Date.parse(hoje) / 86_400_000); return Array.from({ length: qtd }, (_, i) => t[(d * qtd + i) % t.length]); }
/** Resposta certa: traz a chave (ou a forma curta dela, como "4,8 milhões"). O que faltar vai para REVISÃO humana, não é dado como erro certo. */
export function faltouNaResposta(p: PerguntaProva, resposta: string): string[] {
  const r = numeroPorExtenso(numero(resposta)); const formas = (c: string) => { const x = numero(c); const m = /^(\d+)\.(\d)00\.000,00$/.exec(c); return [x, x.replace(/ \([^)]*\)/g, ''), x.replace(/,00$/, ''), ...(m ? [`${m[1]},${m[2]} milh`] : [])]; };
  return p.chaves.filter((g) => !g.some((c) => formas(c).some((f) => r.includes(f)))).map((g) => g.join(' | '));
}
export async function rodarProva(o: { base: BaseDeLeis; guarda: Guarda; responder?: (p: PerguntaProva) => Promise<RespostaDeLei | null>; hoje: string }): Promise<ResultadoProva> {
  const r: ResultadoProva = { quando: new Date().toISOString(), busca: provaDaBusca(o.base) };
  if (o.responder) {
    const a = { total: 0, acertos: 0, naoTestadas: 0, revisar: [] as { id: string; pergunta: string; faltou: string; respondeu?: string }[], dolar: 0 };
    for (const p of amostraDoDia(o.hoje)) { a.total++; const x = await o.responder(p).catch(() => null); if (!x || x.origem === 'busca') { a.naoTestadas++; continue; } a.dolar += x.custo?.dolar ?? 0; const f = faltouNaResposta(p, x.reply); if (f.length) a.revisar.push({ id: p.id, pergunta: p.q, faltou: f.join('; '), respondeu: x.reply.replace(/\s+/g, ' ').slice(0, 600) }); else a.acertos++; }
    r.amostra = a;
  }
  await o.guarda.gravar('leis:prova', Buffer.from(JSON.stringify(r))); console.log(`[leis] prova: busca ${r.busca.acertos}/${r.busca.total}${r.amostra ? `; amostra com IA ${r.amostra.acertos}/${r.amostra.total}, ${r.amostra.revisar.length} para revisar, US$ ${r.amostra.dolar.toFixed(4)}` : ''}`);
  // São perguntas nossas, do banco de provas: nunca conversa de cliente.
  if (r.busca.fora.length) console.log(`[leis] prova, busca fora: ${r.busca.fora.join(' ')}`); for (const x of r.amostra?.revisar ?? []) console.log(`[leis] prova, revisar ${x.id}: faltou "${x.faltou}"; respondeu: ${(x.respondeu ?? '').slice(0, 400)}`); return r;
}
