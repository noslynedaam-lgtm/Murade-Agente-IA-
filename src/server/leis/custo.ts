// Custo estimado por pergunta, em dólar. Preços da página oficial do Gemini (https://aistudio.google.com/docs/pricing), lidos em 24/12/2026.
export type Uso = { entrada: number; saida: number; buscas?: number };
type Preco = { ate?: string; entrada: number; saida: number }; // por 1 milhão de tokens; raciocínio conta como saída
const PRECOS: Record<string, Preco[]> = {
  'gemini-3.1-flash-lite': [{ entrada: 0.25, saida: 1.5 }],
  'gemini-3.8-flash': [{ ate: '2026-12-31', entrada: 0.75, saida: 3.75 }, { entrada: 1.5, saida: 7.5 }],
};
/** Pesquisa Google: 5.000 por mês sem custo nos modelos 3; depois US$ 14 por mil. A estimativa mostra o pior caso à parte. */
export const PRECO_BUSCA = 14 / 1000;
export type Custo = { modelo: string; dolar: number; pesquisa: number; entrada: number; saida: number };
export function custoDe(modelo: string, uso: Uso | undefined, hoje = new Date().toISOString().slice(0, 10)): Custo {
  const p = PRECOS[modelo]?.find((x) => !x.ate || hoje <= x.ate); const u = uso ?? { entrada: 0, saida: 0 };
  return { modelo, dolar: p ? (u.entrada * p.entrada + u.saida * p.saida) / 1e6 : 0, pesquisa: (u.buscas ?? 0) * PRECO_BUSCA, entrada: u.entrada, saida: u.saida };
}
export function usoDaResposta(r: any): Uso {
  const u = r?.usageMetadata ?? {}; const n = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0);
  return { entrada: n(u.promptTokenCount) + n(u.toolUsePromptTokenCount), saida: n(u.candidatesTokenCount) + n(u.thoughtsTokenCount), buscas: (r?.candidates?.[0]?.groundingMetadata?.webSearchQueries ?? []).length };
}
/** Soma do mês em memória (o consumo por escritório continua no armazém do consultor). */
const soma = { mes: '', perguntas: 0, semCusto: 0, dolar: 0, pesquisa: 0 };
export function anotarCusto(c: Custo | null) { const mes = new Date().toISOString().slice(0, 7); if (soma.mes !== mes) Object.assign(soma, { mes, perguntas: 0, semCusto: 0, dolar: 0, pesquisa: 0 }); soma.perguntas++; if (!c || !c.dolar) soma.semCusto++; else { soma.dolar += c.dolar; soma.pesquisa += c.pesquisa; } }
export const custoDoMes = () => ({ ...soma });
