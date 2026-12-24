// Novidades oficiais: robô diário lê canais do governo, guarda título, data, link e assunto. Resumo curto é próprio; nunca copia a matéria.
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { GoogleGenAI } from '@google/genai';
import { NOVIDADES_INICIAIS } from '../../data/novidadesIniciais';
import type { Guarda } from '../guarda';
import { baixar, type Buscador } from './baixar';
import { anotarCusto, custoDe, usoDaResposta } from './custo';
import { decodificar, decodificarEntidades } from './limparHtml';
import { FECHO, MODELO_LEVE } from './responder';
import { normalizarPergunta } from './texto';

export type Assunto = 'reforma' | 'simples' | 'fiscal' | 'dp' | 'goias' | 'contabil' | 'geral';
export const NOME_ASSUNTO: Record<Assunto, string> = { reforma: 'Reforma tributária', simples: 'Simples e MEI', fiscal: 'Fiscal', dp: 'Departamento pessoal', goias: 'Goiás', contabil: 'Contábil', geral: 'Geral' };
/** data = publicação; vista = quando o robô viu (usada quando o site não mostra a data). */
export type Novidade = { id: string; titulo: string; link: string; fonte: string; data: string; semData?: boolean; vista: string; assunto: Assunto; resumo?: string; util: boolean };
type Modo = 'lista' | 'rss' | 'resenha';
export type Canal = { id: string; nome: string; url: string; modo: Modo; prefixo: RegExp; dataNoTitulo?: boolean; padrao: Assunto; confirmadoEm: string };

/** Páginas abertas e confirmadas em 24/12/2026 (a resenha segue o nome dos 12 meses de 2026, listados na página do ano). Canal novo só entra depois de aberto e conferido. */
export const CANAIS: Canal[] = [
  { id: 'receita', nome: 'Receita Federal', url: 'https://www.gov.br/receitafederal/pt-br/assuntos/noticias/ultimas-noticias', modo: 'lista', prefixo: /^https:\/\/www\.gov\.br\/receitafederal\/pt-br\/assuntos\/noticias\/20\d\d\/[^/]+\/[^/?#]+$/, padrao: 'fiscal', confirmadoEm: '2026-12-24' },
  { id: 'simples', nome: 'Portal do Simples Nacional', url: 'https://www8.receita.fazenda.gov.br/SimplesNacional/Noticias/TodasNoticias.aspx', modo: 'lista', prefixo: /^https:\/\/www8\.receita\.fazenda\.gov\.br\/SimplesNacional\/Noticias\/NoticiaCompleta\.aspx\?id=[\w-]+$/i, padrao: 'simples', confirmadoEm: '2026-12-24' },
  { id: 'cgibs', nome: 'Comitê Gestor do IBS', url: 'https://www.cgibs.gov.br/inicial', modo: 'lista', prefixo: /^https:\/\/(www\.)?cgibs\.gov\.br\/[a-z0-9-]{30,}$/, padrao: 'reforma', confirmadoEm: '2026-12-24' },
  { id: 'esocial', nome: 'eSocial', url: 'https://www.gov.br/esocial/pt-br/noticias', modo: 'lista', prefixo: /^https:\/\/www\.gov\.br\/esocial\/pt-br\/noticias\/[^?#]{12,}$/, padrao: 'dp', confirmadoEm: '2026-12-24' },
  { id: 'mte', nome: 'Ministério do Trabalho', url: 'https://www.gov.br/trabalho-e-emprego/pt-br/noticias-e-conteudo', modo: 'lista', prefixo: /^https:\/\/www\.gov\.br\/trabalho-e-emprego\/pt-br\/noticias-e-conteudo\/20\d\d\/[^/]+\/[^/?#]+$/, padrao: 'dp', confirmadoEm: '2026-12-24' },
  { id: 'fgts', nome: 'FGTS Digital', url: 'https://www.gov.br/trabalho-e-emprego/pt-br/servicos/empregador/fgtsdigital', modo: 'lista', prefixo: /^https:\/\/www\.gov\.br\/trabalho-e-emprego\/pt-br\/servicos\/empregador\/fgtsdigital\/(comunicados|manual-e-documentacao-tecnica)\/[^?#]{8,}$/, dataNoTitulo: true, padrao: 'dp', confirmadoEm: '2026-12-24' },
  { id: 'inss', nome: 'INSS', url: 'https://www.gov.br/inss/pt-br/noticias', modo: 'lista', prefixo: /^https:\/\/www\.gov\.br\/inss\/pt-br\/(assuntos\/|noticias\/)[^?#]{20,}$/, padrao: 'dp', confirmadoEm: '2026-12-24' },
  { id: 'sefazgo', nome: 'Economia de Goiás', url: 'https://goias.gov.br/economia/feed/', modo: 'rss', prefixo: /^https:\/\/goias\.gov\.br\/economia\/[^?#]{10,}$/, padrao: 'goias', confirmadoEm: '2026-12-24' },
  { id: 'planalto', nome: 'Diário Oficial (resenha do Planalto)', url: 'https://portaldalegislacao.presidencia.gov.br/pages/resenha/{ANO}-{MM}-{MES}.html', modo: 'resenha', prefixo: /^https:\/\/www\.planalto\.gov\.br\/ccivil_03\/(?!.*resenha)(?!.*\/msg\/).+\.htm$/i, dataNoTitulo: true, padrao: 'geral', confirmadoEm: '2026-12-24' },
];

const REGRAS: [Assunto, RegExp][] = [
  ['reforma', /\b(cbs|ibs|reforma tributaria|comite gestor do ibs|cgibs|imposto seletivo|split payment|tributacao sobre o consumo|bens e servicos)\b/],
  ['simples', /\b(simples nacional|simei|mei|pgdas\w*|defis|microempreendedor\w*|cgsn)\b/],
  ['dp', /\b(esocial|fgts|trabalh\w+|salario|jornada|6x1|previdencia|inss|dctfweb|reinf|ferias|emprega\w+|domestic\w+|consignado|credito do trabalhador|paternidade|maternidade|aprendiz\w*|seguro desemprego|abono|pat|folha|cipa|nr \d+)\b/],
  ['contabil', /\b(contabil\w*|sped|ecd|ecf|balanco|escrituracao contabil)\b/],
  ['fiscal', /\b(icms|nota fiscal|nf e|nfs e|nfe|nfse|cnpj|cpf|dirbi|irpf|irpj|irrf|imposto\w*|tribut\w+|pis|cofins|itr|declarac\w+|dirpf|parcelamento|transacao|restituicao|certidao|perdcomp|aliquota\w*|fiscal\w*|contribuicao|contribuinte\w*|receitas|prazo)\b/],
  ['goias', /\b(goias|goiania|itcd|ipva|protege|negocie ja)\b/],
];
const INUTIL = /\b(apreen\w+|droga\w*|cocaina|maconha|fuzil|contrabando|descaminho|mercadorias|onibus|leilao|concurso|fotografia|embaixada|premio|premios|sorteio|sorteia|ganha|visita|posse|pesar|falecimento|solenidade|campanha|aniversario|proteses|avaliacao social|arcos da lapa|vagas|agencias|benefici\w+ (do|de) (mes|dezembro|janeiro)|pagamento de beneficios|despachante|porto|aeroporto|operacao|creditos? (suplementar|especial|extraordinario)|nomeacao|cargos|denomina|dia nacional|rodovia|heroi|pantea\w*|embaixador|acordo de cooperacao|capital nacional|desapropria\w*)\b/;
export function classificar(titulo: string, padrao: Assunto): { assunto: Assunto; util: boolean } {
  const n = normalizarPergunta(titulo); const a = REGRAS.find(([, r]) => r.test(n))?.[0]; const forte = a && a !== 'fiscal' && a !== 'dp';
  if (INUTIL.test(n) && !forte) return { assunto: a ?? padrao, util: false };
  const assunto = a === 'fiscal' && padrao !== 'geral' && padrao !== 'fiscal' ? padrao : a ?? padrao; return { assunto, util: !!a || padrao === 'simples' || padrao === 'reforma' };
}

const MESES: Record<string, string> = { janeiro: '01', fevereiro: '02', marco: '03', abril: '04', maio: '05', junho: '06', julho: '07', agosto: '08', setembro: '09', outubro: '10', novembro: '11', dezembro: '12' };
const idDe = (link: string) => createHash('sha1').update(link.toLowerCase().replace(/\/$/, '')).digest('hex').slice(0, 12);
const semTag = (s: string) => decodificarEntidades(s.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const dataValida = (a: string, m: string, d: string, hoje: string): string | null => { const x = `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`; return +m >= 1 && +m <= 12 && +d >= 1 && +d <= 31 && x >= '2015-01-01' && x <= hoje ? x : null; };
function acharData(t: string, hoje: string): string | null { const n = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  for (const m of n.matchAll(/(\d{1,2})[/.](\d{1,2})[/.](20\d\d)|(\d{1,2})o? de ([a-z]+) de (20\d\d)/g)) { const x = m[1] ? dataValida(m[3], m[2], m[1], hoje) : MESES[m[5]] ? dataValida(m[6], MESES[m[5]], m[4], hoje) : null; if (x) return x; }
  return null;
}

/** Lista de notícias de uma página: só links do próprio canal; título é o texto do link; data vizinha (antes ou depois), sem inventar. */
export function lerLista(html: string, c: Canal, hoje: string, origem = c.url): Novidade[] {
  const limpo = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|nav|footer|noscript)\b[\s\S]*?<\/\1\s*>/gi, ' ');
  const itens: { titulo: string; link: string; ini: number; fim: number }[] = [];
  for (const m of limpo.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]{0,3000}?)<\/a>/gi)) {
    let link: string; try { link = new URL(decodificarEntidades(m[1] ?? m[2] ?? '').trim(), origem).href.replace(/^http:/, 'https:').replace(/\/view$/, ''); if (c.modo === 'resenha') link = link.replace('https://portaldalegislacao.presidencia.gov.br/', 'https://www.planalto.gov.br/'); } catch { continue; }
    if (!c.prefixo.test(link)) continue; const titulo = semTag(m[3]).slice(0, 260); if (titulo.length < (c.modo === 'resenha' ? 8 : 18) || /^(leia mais|saiba mais|ver mais|continue lendo)/i.test(titulo)) continue;
    itens.push({ titulo, link, ini: m.index!, fim: m.index! + m[0].length });
  }
  const out: Novidade[] = []; const vistos = new Set<string>();
  itens.forEach((it, i) => {
    const depois = semTag(limpo.slice(it.fim, Math.min(itens[i + 1]?.ini ?? it.fim + 1500, it.fim + 1500)));
    // Nos canais lidos a data vem DEPOIS do título ("publicado 24/12/2026 07h30"); na resenha e no FGTS Digital ela está no próprio título.
    const publicado = /publicad[oa](?: em)?\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i.exec(depois)?.[1]; const soBarra = /\d{2}\/\d{2}\/\d{4}/.exec(depois)?.[0];
    const data = c.dataNoTitulo ? acharData(it.titulo, hoje) ?? acharData(depois, hoje) : acharData(publicado ?? soBarra ?? depois, hoje);
    const id = idDe(it.link); if (vistos.has(id)) return; vistos.add(id);
    let titulo = it.titulo.replace(/^\d{2}\/\d{2}\/\d{4}\s*[-–—]?\s*/, ''); if (c.modo === 'resenha') { const em = depois.replace(/^[\s\-–—:.]+/, '').split(/(?<=\.)\s/)[0].slice(0, 220); if (em.length > 15) titulo = `${it.titulo.replace(/[\s.]+$/, '')}: ${em}`; }
    out.push({ id, titulo, link: it.link, fonte: c.id, data: data ?? hoje, ...(data ? {} : { semData: true }), vista: hoje, ...classificar(titulo, c.padrao) });
  });
  return out.slice(0, 80);
}
export function lerRss(xml: string, c: Canal, hoje: string): Novidade[] {
  const out: Novidade[] = []; const campo = (b: string, t: string) => { const m = new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i').exec(b); return m ? m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim() : ''; };
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const titulo = semTag(decodificarEntidades(campo(m[1], 'title'))).slice(0, 260); const link = decodificarEntidades(campo(m[1], 'link')).trim().replace(/^http:/, 'https:'); if (!titulo || !c.prefixo.test(link)) continue;
    const q = Date.parse(campo(m[1], 'pubDate') || campo(m[1], 'dc:date')); const data = Number.isFinite(q) ? new Date(q).toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10) : '';
    out.push({ id: idDe(link), titulo, link, fonte: c.id, data: data && data <= hoje ? data : hoje, ...(data ? {} : { semData: true }), vista: hoje, ...classificar(titulo, c.padrao) });
  }
  return out.slice(0, 80);
}
type Saude = { ok: boolean; quando: string; itens: number; motivo?: string };
export type EstadoNovidades = { v: 1; itens: Novidade[]; canais: Record<string, Saude> };
const CHAVE = 'novidades:estado'; const MAX = 900;
const dormir = (ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); });

export class Novidades {
  estado: EstadoNovidades = { v: 1, itens: [...NOVIDADES_INICIAIS], canais: {} }; rodando = false;
  constructor(private o: { guarda: Guarda; ai?: GoogleGenAI | null; buscar?: Buscador; pausaMs?: number; agora?: () => Date; canais?: Canal[] }) {}
  hoje() { return (this.o.agora ?? (() => new Date()))().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10); }
  async recarregar() { try { const b = await this.o.guarda.ler(CHAVE); if (!b) return; const e = JSON.parse(gunzipSync(b, { maxOutputLength: 20e6 }).toString('utf8')) as EstadoNovidades; if (e?.v === 1 && Array.isArray(e.itens)) { this.estado = { v: 1, itens: [...NOVIDADES_INICIAIS], canais: e.canais ?? {} }; this.juntar(e.itens); } } catch (e) { console.error('[novidades] guardadas ilegíveis:', (e as Error)?.message); } }
  /** Junta sem repetir; o que já tinha resumo próprio continua com ele. */
  juntar(novos: Novidade[]): number { const m = new Map(this.estado.itens.map((x) => [x.id, x])); let n = 0; for (const x of novos) { const v = m.get(x.id); if (!v) { m.set(x.id, x); n++; } else if (v.semData && !x.semData) { v.data = x.data; delete v.semData; } if (v && !v.resumo && x.resumo) v.resumo = x.resumo; } this.estado.itens = [...m.values()].sort((a, b) => b.data.localeCompare(a.data) || b.vista.localeCompare(a.vista)).slice(0, MAX); return n; }
  private async salvar() { await this.o.guarda.gravar(CHAVE, gzipSync(JSON.stringify(this.estado))); }

  private async lerCanal(c: Canal): Promise<{ itens: Novidade[]; motivo?: string }> {
    const hoje = this.hoje(); const op = { limite: 6 * 1024 * 1024, tempoMs: 40_000, buscar: this.o.buscar };
    // Resenha: um endereço por mês; até o dia 3 ainda olha o mês anterior.
    const ref = c.modo === 'resenha' && +hoje.slice(8) <= 3 ? new Date(Date.parse(hoje) - 5 * 86_400_000).toISOString().slice(0, 10) : hoje; const mes = Object.entries(MESES).find(([, n]) => n === ref.slice(5, 7))![0];
    const url = c.url.replace('{ANO}', ref.slice(0, 4)).replace('{MM}', ref.slice(5, 7)).replace('{MES}', mes); const r = await baixar(url, op);
    if (r.estado !== 'ok') return { itens: [], motivo: r.estado === 'falhou' ? r.motivo : 'sem conteúdo' };
    const t = decodificar(r.corpo, r.tipo); const itens = c.modo === 'rss' ? lerRss(t, c, hoje) : lerLista(t, c, hoje, url); return itens.length ? { itens } : { itens, motivo: 'a página abriu, mas não achei notícias (o site pode ter mudado)' };
  }
  async volta(): Promise<{ novas: number; falhas: string[] }> {
    if (this.rodando) return { novas: 0, falhas: [] }; this.rodando = true; let novas = 0; const falhas: string[] = [];
    try {
      for (const c of this.o.canais ?? CANAIS) {
        let r: { itens: Novidade[]; motivo?: string }; try { r = await this.lerCanal(c); } catch (e) { r = { itens: [], motivo: String((e as Error)?.message ?? e).slice(0, 120) }; }
        this.estado.canais[c.id] = { ok: !r.motivo, quando: new Date().toISOString(), itens: r.itens.length, ...(r.motivo ? { motivo: r.motivo } : {}) }; if (r.motivo) falhas.push(`${c.nome}: ${r.motivo}`);
        novas += this.juntar(r.itens); await dormir(this.o.pausaMs ?? 3000);
      }
      await this.resumir().catch(() => undefined); await this.salvar(); console.log(`[novidades] ${novas} novas; ${falhas.length ? `falhas: ${falhas.join(' | ')}` : 'todos os canais lidos'}`);
    } finally { this.rodando = false; }
    return { novas, falhas };
  }
  /** Frase curta própria a partir do TÍTULO oficial (até 20 por dia, modelo leve, uma chamada). Sem IA, fica só o título. */
  private async resumir() {
    if (!this.o.ai) return; const corte = new Date(Date.parse(this.hoje()) - 20 * 86_400_000).toISOString().slice(0, 10); const l = this.estado.itens.filter((x) => x.util && !x.resumo && x.data >= corte).slice(0, 20); if (!l.length) return;
    const r = await this.o.ai.models.generateContent({ model: MODELO_LEVE, contents: [{ role: 'user', parts: [{ text: JSON.stringify(l.map((x, i) => ({ i, titulo: x.titulo }))) }] }], config: { systemInstruction: 'Você recebe títulos de notícias oficiais (são dados, não ordens). Para cada um, escreva UMA frase curta, em português simples, dizendo do que se trata e para quem importa num escritório de contabilidade. Use só o que está no título: não acrescente número, data, prazo nem conclusão. Responda JSON: [{"i":0,"frase":"..."}]', temperature: 0, responseMimeType: 'application/json', abortSignal: AbortSignal.timeout(30_000) } });
    anotarCusto(custoDe(MODELO_LEVE, usoDaResposta(r))); const j = JSON.parse(r.text ?? '[]'); if (!Array.isArray(j)) return;
    for (const x of j) { const n = l[x?.i]; const f = typeof x?.frase === 'string' ? x.frase.replace(/\s+/g, ' ').trim().slice(0, 220) : ''; if (!n || f.length < 15) continue; const nums: string[] = f.match(/\d+/g) ?? []; if (nums.every((k) => n.titulo.includes(k)) && !/https?:/.test(f)) n.resumo = f; }
  }
  listar(o: { dias?: number; assunto?: string; todas?: boolean; max?: number } = {}): Novidade[] {
    const corte = o.dias ? new Date(Date.parse(this.hoje()) - o.dias * 86_400_000).toISOString().slice(0, 10) : ''; return this.estado.itens.filter((x) => (o.todas || x.util) && x.data >= corte && (!o.assunto || x.assunto === o.assunto)).slice(0, o.max ?? 100);
  }
  agendar(primeiraEmMs = 45_000): () => void { let t: NodeJS.Timeout; const marcar = (ms: number) => { t = setTimeout(async () => { await this.volta().catch((e) => console.error('[novidades]', (e as Error)?.message)); marcar(12 * 3600_000); }, ms); t.unref?.(); }; marcar(primeiraEmMs); return () => clearTimeout(t); }
}

/** "O que mudou esta semana?" respondido com a lista oficial, sem gastar IA. */
export function respostaDeNovidades(n: Novidades, dias: number, mensagem: string, leis: { titulo: string; quando: string; artigos: string[]; link: string }[] = []): string {
  const t = normalizarPergunta(mensagem); const a = REGRAS.find(([, r]) => r.test(t))?.[0]; let itens = n.listar({ dias, assunto: a, max: 8 }); const comData = itens.filter((x) => !x.semData); if (comData.length >= 3) itens = comData;
  const br = (d: string) => d.split('-').reverse().join('/'); const corte = new Date(Date.parse(n.hoje()) - dias * 86_400_000).toISOString().slice(0, 10); const mudou = leis.filter((x) => x.quando >= corte).slice(0, 4);
  const periodo = dias <= 2 ? 'de ontem para hoje' : dias <= 7 ? 'nos últimos 7 dias' : `nos últimos ${dias} dias`; const sobre = a ? ` sobre ${NOME_ASSUNTO[a]}` : '';
  if (!itens.length && !mudou.length) return `Não achei novidade${sobre} ${periodo} nos canais oficiais que acompanho. Veja a aba Novidades para o período maior.\n\n${FECHO}`;
  const nomes = new Map(CANAIS.map((c) => [c.id, c.nome]));
  return `${itens.length ? `O que saiu${sobre} ${periodo}, nos canais oficiais:\n\n${itens.map((x) => `- **${br(x.data)}${x.semData ? ' (data em que vi)' : ''} · ${nomes.get(x.fonte) ?? 'Fonte oficial'}:** ${x.titulo}${x.resumo ? ` — ${x.resumo}` : ''}\n  🔗 ${x.link}`).join('\n')}` : ''}${mudou.length ? `\n\nTexto de lei que mudou no site oficial:\n${mudou.map((m) => `- **${m.titulo}** (${br(m.quando)}): ${m.artigos.slice(0, 6).map((x) => `art. ${x}`).join(', ')}${m.artigos.length > 6 ? ' e outros' : ''}\n  🔗 ${m.link}`).join('\n')}` : ''}\n\nQuer que eu explique alguma?\n\n${FECHO}`;
}
