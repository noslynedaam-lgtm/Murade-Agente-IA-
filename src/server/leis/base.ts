// Base de leis do Agente IA: partida embutida (Goiás completo + federais guardadas) + normas baixadas pelo robô + fichas e base conferida.
// Busca por relevância (BM25) com sinônimos, artigo e nome da lei. Não usa IA nem banco. Sem a partida, continua com o que houver.
import fs from 'node:fs';
import path from 'node:path';
import { KNOWLEDGE_BASE_DOCS } from '../../data/knowledgeDocs';
import { FICHAS } from '../../data/fichasLei';
import { RESPOSTAS_PRONTAS } from '../consultor/respostasProntas';
import { NORMAS, NORMA_POR_ID, normasCitadas, type Area } from './catalogo';
import { abrirArquivos, abrirMontado, montar, type DocIndice, type Segmento } from './indice';
import type { Trecho } from './separar';
import { artigosCitados, normalizarPergunta, numeroArtigo, palavras, palavrasDaPergunta, type PalavraPesada } from './texto';

export type Achado = { norma: string; titulo: string; artigo: string; parte: string; texto: string; contexto?: string; link: string; lidoEm: string; tipo: DocIndice['k']; nota: number };
export type Busca = { achados: Achado[]; ms: number; palavras: string[]; corrigidas: Record<string, string> };

const K1 = 1.3; const B = 0.6;
const RESERVA_AREA: Record<string, Area[]> = { fiscal: ['fiscal', 'geral'], dp: ['dp', 'geral'], contabil: ['contabil', 'fiscal', 'geral'] };

export class BaseDeLeis {
  private partida: Segmento | null = null; private conferida: Segmento | null = null;
  private baixadas = new Map<string, Segmento>();
  erroPartida = '';
  /** Dia da última mudança real de lei vista pelo robô: entra na chave do cache (resposta guardada não sobrevive à mudança da lei). */
  marca = '';
  private recentes = new Map<string, Busca>();

  async abrir(prefixo = path.resolve(process.cwd(), 'dados/leis/partida')): Promise<this> {
    try { if (fs.existsSync(`${prefixo}-indice.bin.gz`)) this.partida = abrirArquivos(prefixo); else this.erroPartida = 'arquivo da partida não encontrado'; }
    catch (e) { this.erroPartida = String((e as Error)?.message ?? e).slice(0, 200); console.error('[leis] partida não abriu:', this.erroPartida); }
    await this.montarConferida(); return this;
  }

  /** Fichas (resumo próprio conferido, com link), respostas prontas e blocos da base entram na mesma busca. */
  private async montarConferida() {
    const ent: { doc: DocIndice; trechos: Trecho[] }[] = [];
    for (const f of FICHAS) { const n = NORMA_POR_ID.get(f.norma); ent.push({ doc: { n: f.norma, t: `${f.titulo ?? n?.titulo ?? f.norma} (resumo conferido)`, l: f.link ?? n?.link ?? '', e: f.lidoEm, p: 1.5, r: f.area ?? n?.area ?? 'geral', s: `${f.fala ?? ''} ${n?.assunto ?? ''}`, k: 'ficha' }, trechos: [{ a: f.artigo.toUpperCase().replace(/^CL\./, 'cl.'), g: f.parte ?? '', t: f.resumo, c: f.fala ?? '' }] }); }
    for (const r of RESPOSTAS_PRONTAS) ent.push({ doc: { n: `pronta:${r.id}`, t: `Resposta conferida: ${r.perguntas[0]}`, l: r.fontes[0]?.url ?? '', e: r.conferidoEm, p: 1.05, r: r.area === 'dp' || r.area === 'contabil' ? r.area : 'fiscal', s: '', k: 'base' }, trechos: [{ a: '', g: '', t: r.resposta, c: r.perguntas.join(' / ') }] });
    for (const d of KNOWLEDGE_BASE_DOCS) {
      if (d.category === 'aviso-legal') continue;
      const partes = d.content.split(/\n(?=#{1,4} )/).flatMap((x) => { const o: string[] = []; let b = ''; for (const l of x.split('\n')) { if (b.length + l.length > 1300 && b) { o.push(b); b = ''; } b += `${l}\n`; } if (b.trim().length > 60) o.push(b); return o; });
      ent.push({ doc: { n: `base:${d.id}`, t: `Base conferida: ${d.title}`, l: d.officialLink ?? '', e: d.lastUpdated, p: 0.9, r: d.category === 'dp-trabalhista' ? 'dp' : d.category === 'contabil' ? 'contabil' : 'fiscal', s: d.tags.join(' '), k: 'base' }, trechos: partes.map((t) => ({ a: '', g: '', t: t.trim(), c: '' })) });
    }
    this.conferida = abrirMontado(await montar(ent, 'fichas'));
  }

  /** Norma lida agora pelo robô: entra no lugar da versão embutida. */
  async trocarNorma(id: string, trechos: Trecho[], lidoEm: string): Promise<void> {
    const n = NORMA_POR_ID.get(id); if (!n || !trechos.length) return;
    const seg = abrirMontado(await montar([{ doc: { n: id, t: n.titulo, l: n.link, e: lidoEm, p: n.peso, r: n.area, s: n.assunto, k: 'norma' }, trechos }], lidoEm));
    this.baixadas.set(id, seg);
    this.partida?.docs.forEach((d, i) => { if (d.n === id) this.partida!.vivos[i] = 0; });
    this.recentes.clear();
  }

  private segmentos(): Segmento[] { return [this.partida, this.conferida, ...this.baixadas.values()].filter((x): x is Segmento => !!x); }
  temPartida() { return !!this.partida; }

  private corrigir(p: string, segs: Segmento[]): string | null {
    if (p.length < 4 || /\d/.test(p)) return null;
    const letras = 'aeiourstnmldcpbfgvhjqxz'; const cand = new Set<string>();
    for (let i = 0; i <= p.length; i++) {
      if (i < p.length) cand.add(p.slice(0, i) + p.slice(i + 1));
      if (i < p.length - 1) cand.add(p.slice(0, i) + p[i + 1] + p[i] + p.slice(i + 2));
      for (const l of letras) { cand.add(p.slice(0, i) + l + p.slice(i)); if (i < p.length) cand.add(p.slice(0, i) + l + p.slice(i + 1)); }
    }
    let melhor: string | null = null; let vezes = 7;
    for (const c of cand) { let v = 0; for (const s of segs) { const i = s.achar(c); if (i >= 0) v += s.quantos(i); } if (v > vezes) { vezes = v; melhor = c; } }
    return melhor;
  }

  buscar(pergunta: string, opcoes: { max?: number; area?: string; uf?: string } = {}): Busca {
    const ini = performance.now(); const max = Math.min(opcoes.max ?? 6, 12); const q = String(pergunta ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200);
    const chave = `${max}|${opcoes.area ?? ''}|${opcoes.uf ?? ''}|${q}`; const guardada = this.recentes.get(chave); if (guardada) return { ...guardada, ms: performance.now() - ini };
    const segs = this.segmentos(); const norm = normalizarPergunta(q); const citadas = normasCitadas(norm); const idsCitados = new Set(citadas.map((n) => n.id)); const arts = artigosCitados(q);
    // O número da lei e do artigo já foi entendido: não conta como palavra solta.
    const tirar = new Set<string>(); for (const a of arts) for (const x of a.split('-')) tirar.add(x);
    for (const n of citadas) { const m = n.ap.exec(norm); if (m) for (const x of palavras(m[0])) tirar.add(x); }
    let termos: PalavraPesada[] = palavrasDaPergunta(q).filter((t) => !tirar.has(t.p));
    const corrigidas: Record<string, string> = {}; const total = segs.reduce((s, x) => s + x.n, 0) || 1;
    const df = new Map<string, number>();
    const contar = (p: string) => { let v = df.get(p); if (v === undefined) { v = 0; for (const s of segs) { const i = s.achar(p); if (i >= 0) v += s.quantos(i); } df.set(p, v); } return v; };
    termos = termos.map((t) => { if (contar(t.p) > 0) return t; const c = t.peso >= 0.8 ? this.corrigir(t.p, segs) : null; if (!c) return t; corrigidas[t.p] = c; return { p: c, peso: t.peso * 0.9 }; });
    if (Object.keys(corrigidas).length) { const extra = palavrasDaPergunta(q.split(' ').join(' ')); for (const e of extra) if (!termos.some((t) => t.p === e.p) && !tirar.has(e.p) && !(e.p in corrigidas)) termos.push(e); }
    const principais = termos.filter((t) => t.peso >= 0.8); const somaPrincipais = principais.reduce((s, t) => s + Math.log(1 + total / (contar(t.p) + 1)), 0) || 1;
    const areas = opcoes.area ? RESERVA_AREA[opcoes.area] : undefined;
    const outroEstado = /\b(sao paulo|minas|bahia|parana|rio de janeiro|distrito federal|santa catarina|mato grosso|tocantins|maranhao|ceara|pernambuco)\b/.test(norm) || (!!opcoes.uf && opcoes.uf !== 'GO');
    const pedeGoias = /\b(goias|goiania|go|sefaz|rcte|estadual)\b/.test(norm) || opcoes.uf === 'GO';
    const temaEstadual = /\b(icms|ipva|itcd|itcmd|heranca|doacao|st|cest|difal|nota|notas|nfe|nfce|mercadoria|mercadorias|produtor|outorgado|protege|substituicao|frete|transporte|estoque|inventario|beneficio)\b/.test(norm);
    const pedeTabela = /\b(anexo|tabela|ncm|cest|apendice|produto|mercadoria|mva|iva|cfop|cst)\b|\d{4}/.test(norm);
    const cand: { s: Segmento; t: number; nota: number }[] = [];
    for (const s of segs) {
      const nota = new Float32Array(s.n); const cob = new Float32Array(s.n); const tocados: number[] = [];
      for (const t of termos) {
        const i = s.achar(t.p); if (i < 0) continue; const d = contar(t.p); const idf = Math.log(1 + (total - d + 0.5) / (d + 0.5)); const forte = t.peso >= 0.8; const raro = Math.log(1 + total / (d + 1));
        s.percorrer(i, (x, v) => { if (nota[x] === 0) tocados.push(x); nota[x] += t.peso * idf * ((v * (K1 + 1)) / (v + K1 * (1 - B + (B * s.tam[x]) / s.media))); if (forte) cob[x] += raro; });
      }
      const pesoDoc = s.docs.map((d, i) => {
        if (!s.vivos[i]) return 0; let p = d.p;
        if (areas) p *= areas.includes(d.r as Area) ? 1.12 : 0.85;
        if (idsCitados.size) p *= idsCitados.has(d.n) ? 2.6 : d.k === 'ficha' ? 0.8 : 0.7;
        const goias = d.n.startsWith('go:') || /^r?cte\d*$/.test(d.n); if (goias && outroEstado && !pedeGoias) p *= 0.4; else if (goias && pedeGoias) p *= 1.25; else if (goias && !temaEstadual) p *= 0.7;
        const assunto = new Set(palavras(`${d.s} ${d.t}`)); let bateu = 0; for (const t of principais) if (assunto.has(t.p)) bateu++; if (principais.length) p *= 1 + 0.3 * (bateu / principais.length);
        return p;
      });
      const melhores: { t: number; nota: number }[] = []; let corte = 0;
      const guardar = (t: number, v: number) => { if (v <= corte && melhores.length >= 50) return; melhores.push({ t, nota: v }); if (melhores.length > 200) { melhores.sort((a, b) => b.nota - a.nota); melhores.length = 50; corte = melhores[49].nota; } };
      for (const x of tocados) { const p = pesoDoc[s.docDe[x]]; if (p) guardar(x, nota[x] * (s.docs[s.docDe[x]].k === 'norma' && !s.artigo(x) && !pedeTabela ? 0.7 : 1) * p * (0.45 + 0.55 * (cob[x] / somaPrincipais))); }
      if (arts.length) s.docs.forEach((d, i) => {
        if (!s.vivos[i]) return; const citado = idsCitados.has(d.n); if (idsCitados.size ? !citado : !NORMA_POR_ID.has(d.n) || d.p < 1.05) return;
        for (const a of arts) s.doArtigo(i, a).slice(0, 12).forEach((t, ordem) => { const v = (nota[t] * pesoDoc[i] + (citado ? 60 : 6)) * (1 - ordem * 0.01); melhores.push({ t, nota: citado ? v + 40 : v * 1.5 }); });
      });
      for (const m of melhores.sort((a, b) => b.nota - a.nota).slice(0, 50)) cand.push({ s, ...m });
    }
    cand.sort((a, b) => b.nota - a.nota); const vistos = new Set<string>(); const lidos: { c: (typeof cand)[number]; x: ReturnType<Segmento['texto']> }[] = [];
    // Refino: palavras da pergunta juntas no texto valem mais; o começo do artigo (caput) também.
    const pares: string[] = []; const seq = palavras(q).map((p) => corrigidas[p] ?? p); for (let i = 1; i < seq.length; i++) pares.push(`${seq[i - 1]} ${seq[i]}`);
    for (const c of cand.slice(0, 60)) {
      const x = c.s.texto(c.t); const texto = ` ${palavras(`${x.c ?? ''} ${x.t}`).join(' ')} `; let j = 0; for (const p of pares) if (texto.includes(` ${p} `)) j++;
      const inicio = new Set([...palavras(x.t.slice(0, 200)), ...palavras(x.doc.k === 'norma' ? x.doc.s : '')]); let noInicio = 0; for (const t of principais) if (inicio.has(t.p)) noInicio++;
      c.nota *= 1 + 0.12 * Math.min(j, 4) + (x.a && !x.c ? 0.06 : 0) + (principais.length ? 0.35 * (noInicio / principais.length) : 0); if (/^Art\. \S+ ?\(?(revogad|sem reda)/i.test(x.t) && !arts.length) c.nota *= 0.4;
      lidos.push({ c, x });
    }
    lidos.sort((a, b) => b.c.nota - a.c.nota);
    const porArtigo = new Map<string, number>(); const porDoc = new Map<string, number>(); const achados: Achado[] = [];
    for (const { c, x } of lidos) {
      if (achados.length >= max) break; const k = x.t.slice(0, 160); if (vistos.has(k)) continue;
      const ka = `${x.doc.n}|${x.g}|${x.a}|${x.doc.k}`; const nd = porDoc.get(x.doc.n) ?? 0; const na = porArtigo.get(ka) ?? 0;
      if (na >= (idsCitados.size && arts.length ? 4 : 2) || nd >= (idsCitados.size ? max : Math.max(3, Math.ceil(max / 2)))) continue;
      vistos.add(k); porArtigo.set(ka, na + 1); porDoc.set(x.doc.n, nd + 1);
      achados.push({ norma: x.doc.n, titulo: x.doc.t, artigo: x.a, parte: x.g, texto: x.t, ...(x.c && x.doc.k === 'norma' ? { contexto: x.c } : {}), link: x.doc.l, lidoEm: x.doc.e, tipo: x.doc.k, nota: Math.round(c.nota * 100) / 100 });
    }
    const r: Busca = { achados, ms: performance.now() - ini, palavras: termos.filter((t) => t.peso >= 0.8).map((t) => t.p), corrigidas };
    this.recentes.set(chave, r); if (this.recentes.size > 150) this.recentes.delete(this.recentes.keys().next().value!);
    return r;
  }

  /** Texto vigente de um artigo (junta os pedaços). null = a norma está na base e o artigo não; undefined = a base não tem o texto integral dela. */
  lerArtigo(norma: string, artigo: string, limite = 6000): { texto: string; lidoEm: string } | null | undefined {
    let tem = false;
    for (const s of [...this.baixadas.values(), this.partida].filter((x): x is Segmento => !!x)) for (let i = 0; i < s.docs.length; i++) {
      if (s.docs[i].n !== norma || !s.vivos[i]) continue; tem = true;
      const l = s.doArtigo(i, numeroArtigo(artigo)); if (l.length) return { texto: l.map((t) => s.texto(t).t).join('\n').slice(0, limite), lidoEm: s.docs[i].e };
    }
    return tem ? null : undefined;
  }
  fichaDo(norma: string, artigo: string): string | undefined { const f = FICHAS.filter((x) => x.norma === norma && x.artigo.toUpperCase() === artigo.toUpperCase()); return f.length ? f.map((x) => x.resumo).join('\n') : undefined; }

  /** Situação para a tela e para o robô noturno. */
  situacao() {
    const linhas = NORMAS.map((n) => {
      const b = this.baixadas.get(n.id); const d = b?.docs[0] ?? this.partida?.docs.find((x) => x.n === n.id);
      return { id: n.id, titulo: n.titulo, area: n.area, link: n.link, origem: b ? 'site' : d ? 'partida' : FICHAS.some((f) => f.norma === n.id) ? 'resumo' : 'falta', lidoEm: d?.e ?? '', robo: n.robo };
    });
    return { normas: linhas, documentos: this.segmentos().reduce((s, x) => s + x.docs.length, 0), trechos: this.segmentos().reduce((s, x) => s + x.n, 0), bytesIndice: this.segmentos().reduce((s, x) => s + x.bytes(), 0), erroPartida: this.erroPartida, partida: this.partida?.gerado ?? '' };
  }
}

let unica: Promise<BaseDeLeis> | null = null;
/** A base do serviço (uma só para o chat, o consultor e o robô). */
export const baseDeLeis = (): Promise<BaseDeLeis> => (unica ??= new BaseDeLeis().abrir());
