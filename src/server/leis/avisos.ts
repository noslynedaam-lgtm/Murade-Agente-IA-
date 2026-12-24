// Avisos de lei para o Fiscal, o DP e o Contábil: classifica (urgente, importante, comum), diz a quem interessa e junta as repetidas.
// Regra da casa: urgente só quando muda prazo, obrigação, valor ou documento que vale em até 90 dias E a data foi achada na página oficial
// (ou o sistema do governo está fora do ar). Na dúvida, "importante".
import { createHash } from 'node:crypto';
import { AVISOS_CURADOS, type Curado } from '../../data/avisosCurados';
import type { Guarda } from '../guarda';
import type { Assunto, Novidade } from './novidades';
import { normalizarPergunta } from './texto';

export const SISTEMAS = ['fiscal', 'dp', 'contabil'] as const;
export type Sistema = (typeof SISTEMAS)[number];
export type Nivel = 'urgente' | 'importante' | 'comum';
const PESO: Record<Nivel, number> = { urgente: 2, importante: 1, comum: 0 };
const menor = (a: Nivel, b: Nivel): Nivel => (PESO[a] <= PESO[b] ? a : b);

const DIA = 86_400_000;
export const somarDias = (iso: string, n: number) => new Date(Date.parse(iso) + n * DIA).toISOString().slice(0, 10);
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/º|°/g, 'o');

/** Data em que a mudança vale. Só de "a partir de", "até", "em vigor em" etc. seguido de data; sem data escrita, devolve null. */
export function acharVigencia(titulo: string, texto: string, publicada: string): string | null {
  const DATA = String.raw`(?:(\d{1,2})o?[/.](\d{1,2})(?:[/.](20\d\d))?|(\d{1,2})o? de (${MESES.join('|')})(?: de (20\d\d))?)`;
  const montar = (m: RegExpMatchArray): string | null => {
    const d = +(m[1] ?? m[4]); const mes = m[2] ? +m[2] : MESES.indexOf(m[5]) + 1; let ano = +(m[3] ?? m[6] ?? 0);
    if (!(mes >= 1 && mes <= 12 && d >= 1 && d <= 31)) return null;
    const iso = (a: number) => `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!ano) { ano = +publicada.slice(0, 4); if (iso(ano) < somarDias(publicada, -31)) ano++; } // "até 15 de janeiro" dito em novembro = janeiro seguinte
    const x = iso(ano); if (new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) !== x) return null;
    return x >= somarDias(publicada, -31) && x <= somarDias(publicada, 800) ? x : null;
  };
  const varrer = (t: string, antes: string) => { for (const m of semAcento(t).matchAll(new RegExp(String.raw`(?:${antes})\s+(?:o dia |dia )?${DATA}`, 'g'))) { const x = montar(m); if (x) return x; } return null; };
  return varrer(titulo, 'a partir de|desde|ate|em vigor em|para|em') ?? varrer(texto.slice(0, 20_000), 'a partir de|em vigor em|vigor (?:em|no)|prorrogad\\w+ (?:para|ate)|adiad\\w+ para|prazo (?:final )?(?:e|ate|termina em)|ate');
}

const MUDA = /\b(adia|adiad[ao]s?|adiam|adiamento|prorrog\w+|novos? prazos?|(amplia\w*|estende\w*|antecipa\w*) (o |os )?prazos?|suspen\w+ (o |a |os |as )?(envio|entrega|prazo|prazos|transmissao|recolhimento|recolhimentos)|entram? em vigor|passam? a (valer|ser obrigat\w+)|versao obrigatoria|tornam? obrigat\w+|obrigat\w+ a partir)\b/;
const VALOR = /\b(salario minimo|tabelas? (do |de |da )?(inss|irrf|imposto de renda|aliquotas)|teto do inss|reajust\w+ (os )?valores previdenciarios|novas? aliquotas?|atualizacao de valores devidos)\b/;
const OBRIGA = /\b(devem|deve|precisam?|serao? obrigad\w+ a|sera obrigat\w+)\b.*\b(informar|atualizar|enviar|entregar|declarar|emitir|recolher|usar|prazo|ate)\b/;
const FORA_DO_AR = /\b(fora do ar|indisponib\w+|instabilidade|indisponivel)\b|\bsuspens\w+ (o |a )?(envio|transmissao)\b/;
const AINDA_NAO = /\b(preparam?|estuda\w*|propoe\w*|proposta|projeto|debate\w*|discut\w+|podem?|podera\w*|preve|avalia\w*|audiencia|consulta publica|reuniao|reune\w*)\b/;
const NOTICIARIO = /\b(seminario|coletiva|balanco da gestao|premia\w*|inscricoes|pesquisas?|ministro|luiz marinho|recorde|levantamento|comissao de etica|estrutura organizacional|e falsa|fila|tempo medio|arrecadacao)\b/;
const TESTE = /\b(ambiente de testes?|producao restrita|teste piloto|homologacao)\b/;
const UF = /[/(]\s?(AC|AL|AP|AM|BA|CE|DF|ES|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/;
const LOCAL = /\b(no|em) municipios?\b|\bno estado d[eo]\b|\bem (sao paulo|minas gerais|alagoas|bahia|parana)\b/;
const REGRA_NOVA = /\b(decreto|lei|lei complementar|medida provisoria|instrucao normativa|portaria|resolucao|ato conjunto|nota orientativa|edital|altera\w*|atualiz\w+|regulament\w+|muda\w*|novas?|novos?|prazos?|aprova\w*|amplia\w*|aperfeico\w+|define\w*|esclarec\w+|orienta\w*|orientac\w+|implanta\w*|documentacao|exclusao|obrigat\w+|vence\w*|informar)\b/;
const FORTE = (n: string) => MUDA.test(n) || VALOR.test(n) || OBRIGA.test(n) || FORA_DO_AR.test(n);

/** Nível da notícia pelo título; a data (vigência) vem do título ou da página oficial. */
export function nivelDe(x: Pick<Novidade, 'titulo' | 'data' | 'util'> & { vigencia?: string | null }): Nivel {
  if (!x.util) return 'comum'; const n = normalizarPergunta(x.titulo);
  if (TESTE.test(n) || NOTICIARIO.test(n)) return 'comum';
  if (UF.test(x.titulo) || LOCAL.test(n)) return 'comum'; // vale só para uma cidade ou outro estado
  if (AINDA_NAO.test(n)) return FORTE(n) ? 'importante' : 'comum';
  if (FORA_DO_AR.test(n)) return 'urgente';
  if (FORTE(n)) { const v = x.vigencia ?? acharVigencia(x.titulo, '', x.data); return v && v >= somarDias(x.data, -31) && v <= somarDias(x.data, 90) ? 'urgente' : 'importante'; }
  return REGRA_NOVA.test(n) ? 'importante' : 'comum';
}

const DONO: Record<Assunto, Sistema[]> = { reforma: ['fiscal', 'contabil'], simples: ['fiscal'], fiscal: ['fiscal'], goias: ['fiscal'], dp: ['dp'], contabil: ['contabil'], geral: [] };
const TAMBEM: [RegExp, Sistema[]][] = [
  [/\b(simples nacional|mei|cgsn|irpj|csll|pis|cofins|dirbi|lucro (real|presumido))\b/, ['contabil']], [/\bsalario minimo\b/, ['fiscal', 'contabil']],
  [/\bdctfweb\b/, ['fiscal', 'dp']], [/\breinf\b/, ['fiscal', 'dp']], [/\b(irrf|tabelas? (do |de )?imposto de renda)\b/, ['dp', 'contabil']], [/\b(cnpj|certidao)\b/, ['dp', 'contabil']],
];
/** A quem interessa: o sistema dono do assunto recebe o nível cheio; os outros, no máximo "importante". */
export function niveisPorSistema(x: Novidade): Partial<Record<Sistema, Nivel>> {
  const nivel = nivelDe(x); const n = normalizarPergunta(x.titulo); const r: Partial<Record<Sistema, Nivel>> = {};
  for (const s of DONO[x.assunto] ?? []) r[s] = nivel;
  for (const [re, ss] of TAMBEM) if (re.test(n)) for (const s of ss) r[s] ??= menor(nivel, 'importante');
  return r;
}
/** Vale a pena abrir a página oficial (para o resumo e a data)? */
export const mereceLeitura = (x: Novidade) => x.util && Object.keys(niveisPorSistema(x)).length > 0 && nivelDe(x) !== 'comum' && !curadoDe(x);

export function curadoDe(x: Pick<Novidade, 'titulo' | 'link' | 'data'>): Curado | undefined {
  const n = normalizarPergunta(x.titulo); return AVISOS_CURADOS.find((c) => c.link === x.link || (x.data >= c.de && x.data <= c.ate && c.mesmo.test(n)));
}
export type Aviso = {
  chave: string; nivel: Nivel; titulo: string; resumo: string | null; desdeQuando: string | null; vigencia: string | null; oQueFazer: string[]; link: string; fonte: string; data: string; semData?: boolean; assunto: string;
  /** Até quando fica em destaque no Início. Depois continua na tela "Leis e novidades". */
  destaqueAte: string | null;
  /** null = não mexe no sistema; 'ajustado' só com confirmação da equipe no registro curado; 'nao_conferido' = urgente achado pelo robô, que ninguém da equipe olhou ainda. */
  situacaoNoSistema: null | 'ajustado' | 'conferindo' | 'nao_conferido'; confirmado?: { por: string; em: string };
  /** Notícias repetidas que esta substitui (o sistema junta o "já li"). */
  substitui?: string[];
};
const br = (d: string) => d.split('-').reverse().join('/');
const destaque = (data: string, vig: string | null, fora: boolean) => (fora ? somarDias(data, 3) : [somarDias(data, 60), somarDias(vig && vig > data ? vig : data, 15)].sort()[0]);
const PALAVRAS_VAZIAS = new Set('para pela pelo como sobre com dos das que uma nos nas por sua seu mais sera federal receita nacional'.split(' '));
const palavras = (t: string) => new Set(normalizarPergunta(t).split(' ').filter((p) => p.length > 3 && !PALAVRAS_VAZIAS.has(p)));
/** Mesmo fato publicado por dois órgãos: títulos muito parecidos em até 5 dias. */
export function parecidos(a: { titulo: string; data: string }, b: { titulo: string; data: string }): boolean {
  if (Math.abs(Date.parse(a.data) - Date.parse(b.data)) > 5 * DIA) return false; const x = palavras(a.titulo); const y = palavras(b.titulo); if (x.size < 4 || y.size < 4) return false;
  let c = 0; for (const p of x) if (y.has(p)) c++; return c / (x.size + y.size - c) >= 0.6;
}

/** Lista pronta para um sistema, da mais nova para a mais antiga. Nenhum dado de cliente entra ou sai daqui. */
export function montarAvisos(itens: Novidade[], sistema: Sistema, o: { hoje: string; desde: string; nomeFonte: (id: string) => string; nomeAssunto: (a: Assunto) => string; max?: number }): Aviso[] {
  const out: Aviso[] = AVISOS_CURADOS.filter((c) => c.niveis[sistema] && c.data >= o.desde && c.data <= o.hoje).map((c) => {
    const ok = c.ajustado[sistema]; const afeta = c.afeta.includes(sistema);
    return { chave: c.chave, nivel: c.niveis[sistema]!, titulo: c.titulo, resumo: c.resumo, desdeQuando: c.desdeQuando, vigencia: c.vigencia, oQueFazer: c.fazerNoSistema?.[sistema] ?? c.oQueFazer, link: c.link, fonte: o.nomeFonte(c.fonte), data: c.data, assunto: c.assunto, destaqueAte: c.niveis[sistema] === 'urgente' ? destaque(c.data, c.vigencia, false) : null, situacaoNoSistema: !afeta ? null : ok ? 'ajustado' : 'conferindo', ...(afeta && ok ? { confirmado: ok } : {}), substitui: itens.filter((x) => curadoDe(x) === c).map((x) => x.id).slice(0, 50) };
  });
  const usados: { titulo: string; data: string; aviso: Aviso }[] = [];
  for (const x of [...itens].sort((a, b) => b.data.localeCompare(a.data))) {
    if (x.data < o.desde || !x.util || curadoDe(x)) continue; const nivel = niveisPorSistema(x)[sistema]; if (!nivel) continue;
    const igual = usados.find((u) => parecidos(u, x)); const vig = x.vigencia ?? acharVigencia(x.titulo, '', x.data);
    const aviso: Aviso = { chave: x.id, nivel, titulo: x.titulo, resumo: x.resumo ?? null, desdeQuando: vig ? `Data que está no aviso oficial: ${br(vig)}.` : null, vigencia: vig, oQueFazer: x.fazer ?? [], link: x.link, fonte: o.nomeFonte(x.fonte), data: x.data, ...(x.semData ? { semData: true } : {}), assunto: o.nomeAssunto(x.assunto), destaqueAte: nivel === 'urgente' ? destaque(x.data, vig, FORA_DO_AR.test(normalizarPergunta(x.titulo))) : null, situacaoNoSistema: nivel === 'urgente' ? 'nao_conferido' : null };
    // Repetida: fica uma só, com o nível mais alto das duas.
    if (igual) { (igual.aviso.substitui ??= []).push(x.id); if (PESO[nivel] > PESO[igual.aviso.nivel]) { const { nivel: n, vigencia, desdeQuando, destaqueAte, situacaoNoSistema } = aviso; Object.assign(igual.aviso, { nivel: n, vigencia, desdeQuando, destaqueAte, situacaoNoSistema }); } continue; }
    out.push(aviso); usados.push({ titulo: x.titulo, data: x.data, aviso });
  }
  return out.sort((a, b) => b.data.localeCompare(a.data) || PESO[b.nivel] - PESO[a.nivel]).slice(0, o.max ?? 200);
}

/** Quem avisa no celular: a mesma pessoa pode usar os três sistemas. O primeiro que reservar a notícia para a pessoa é o único que avisa.
 *  Pessoa = código embaralhado do login (o login não vem). Guarda por 30 dias. */
export class ReservasDeAviso {
  private m = new Map<string, { s: Sistema; em: number }>(); private pronto: Promise<void>;
  constructor(private guarda: Guarda, private agora: () => number = Date.now) { this.pronto = this.abrir(); }
  private async abrir() { try { const b = await this.guarda.ler('leis:reservas'); if (b) for (const [k, v] of JSON.parse(b.toString('utf8'))) this.m.set(k, v); } catch { /* começa vazia */ } }
  private k(chave: string, pessoa: string) { return createHash('sha256').update(`${chave}|${pessoa}`).digest('base64url').slice(0, 22); }
  async reservar(chave: string, sistema: Sistema, pessoas: string[]): Promise<string[]> {
    await this.pronto; const corte = this.agora() - 30 * DIA; for (const [k, v] of this.m) if (v.em < corte) this.m.delete(k);
    const livres = pessoas.filter((p) => { const k = this.k(chave, p); const v = this.m.get(k); if (v) return v.s === sistema; this.m.set(k, { s: sistema, em: this.agora() }); return true; });
    await this.guarda.gravar('leis:reservas', Buffer.from(JSON.stringify([...this.m].slice(-50_000)))); return livres;
  }
  /** O aviso não chegou a nenhum aparelho: devolve a vez para outro sistema. */
  async devolver(chave: string, sistema: Sistema, pessoas: string[]) { await this.pronto; for (const p of pessoas) { const k = this.k(chave, p); if (this.m.get(k)?.s === sistema) this.m.delete(k); } await this.guarda.gravar('leis:reservas', Buffer.from(JSON.stringify([...this.m]))); }
}
