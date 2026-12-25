// Robô "Leis em dia": lê a lista fixa de normas nos sites oficiais, uma por vez, compara com a guardada e registra o que mudou.
// Falhou o site = continua com a última boa e a tela mostra a idade. Página estranha (curta, cortada, de erro) nunca substitui a boa.
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Guarda } from '../guarda';
import { baixar, type Buscador } from './baixar';
import type { BaseDeLeis } from './base';
import { NORMAS, NORMA_POR_ID, type Norma } from './catalogo';
import { decodificar, limparHtml } from './limparHtml';
import { separar, type Trecho } from './separar';

type Ficha = { hash: string; lidoEm: string; conferidoEm: string; etag?: string; modificado?: string; artigos: number; erro?: string; erroEm?: string; marcas?: Record<string, string> };
export type Mudanca = { norma: string; titulo: string; quando: string; artigos: string[]; link: string };
type Estado = { v: 1; normas: Record<string, Ficha>; mudancas: Mudanca[]; ultimaVolta?: string };
export type OpcoesRobo = { base: BaseDeLeis; guarda: Guarda; buscar?: Buscador; pausaMs?: number; normas?: Norma[]; agora?: () => Date; aoMudar?: (m: Mudanca) => void };

const dia = (d: Date) => d.toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }).slice(0, 10);
const hash = (s: string) => createHash('sha256').update(s).digest('base64url').slice(0, 16);
const dormir = (ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); });
const CHAVE = 'leis:estado';

/** Impressão de cada artigo, para dizer QUAIS mudaram. */
export function marcasDosArtigos(trechos: Trecho[]): Record<string, string> {
  const j = new Map<string, string>(); for (const t of trechos) if (t.a) { const k = t.g ? `${t.g} ${t.a}` : t.a; j.set(k, (j.get(k) ?? '') + t.t.replace(/\s+/g, ' ')); }
  return Object.fromEntries([...j].map(([k, v]) => [k, hash(v).slice(0, 8)]));
}

export class RoboLeis {
  estado: Estado = { v: 1, normas: {}, mudancas: [] }; rodando = false; atual = '';
  constructor(private o: OpcoesRobo) {}
  private hoje() { return (this.o.agora ?? (() => new Date()))(); }

  /** Ao subir: recoloca as normas que já tinham sido baixadas (banco ou pasta), sem ir à internet. */
  async recarregar(): Promise<number> {
    try { const b = await this.o.guarda.ler(CHAVE); if (b) { const e = JSON.parse(gunzipSync(b, { maxOutputLength: 20e6 }).toString('utf8')); if (e?.v === 1 && e.normas) this.estado = { v: 1, normas: e.normas, mudancas: Array.isArray(e.mudancas) ? e.mudancas : [], ultimaVolta: e.ultimaVolta }; } } catch (e) { console.error('[leis] estado guardado ilegível:', (e as Error)?.message); }
    let n = 0;
    for (const [id, f] of Object.entries(this.estado.normas)) {
      if (!NORMA_POR_ID.has(id) || !f.hash) continue;
      try { const b = await this.o.guarda.ler(`leis:${id}`); if (!b) { delete f.etag; delete f.modificado; continue; } const t = JSON.parse(gunzipSync(b, { maxOutputLength: 60e6 }).toString('utf8')) as Trecho[]; await this.o.base.trocarNorma(id, t, f.lidoEm); n++; } catch (e) { delete f.etag; delete f.modificado; console.error(`[leis] ${id} guardada ilegível:`, (e as Error)?.message); }
    }
    this.o.base.marca = this.estado.mudancas[0]?.quando ?? ''; return n;
  }
  private async salvar() { await this.o.guarda.gravar(CHAVE, gzipSync(JSON.stringify(this.estado))); }

  /** Lê uma norma. Devolve o que aconteceu. */
  async lerNorma(n: Norma): Promise<'nova' | 'igual' | 'mudou' | 'falhou'> {
    const f: Ficha = this.estado.normas[n.id] ?? { hash: '', lidoEm: '', conferidoEm: '', artigos: 0 }; const agora = this.hoje(); const falhar = (motivo: string) => { f.erro = motivo.slice(0, 160); f.erroEm = agora.toISOString(); this.estado.normas[n.id] = f; return 'falhou' as const; };
    const r = await baixar(n.link, { pesada: n.pesada, etag: f.hash ? f.etag : undefined, modificado: f.hash ? f.modificado : undefined, buscar: this.o.buscar });
    if (r.estado === 'falhou') return falhar(r.motivo);
    if (r.estado === 'igual') { f.conferidoEm = dia(agora); delete f.erro; delete f.erroEm; this.estado.normas[n.id] = f; return 'igual'; }
    const { paragrafos, riscados } = await limparHtml(decodificar(r.corpo, r.tipo)); const s = separar(paragrafos, n.estilo, agora.getTime());
    if (s.artigos < n.minimo) return falhar(`página veio com ${s.artigos} artigos (esperado ${n.minimo} ou mais)`);
    if (f.artigos && s.artigos < f.artigos * 0.8) return falhar(`página veio com ${s.artigos} artigos; a guardada tem ${f.artigos}`);
    if (riscados > paragrafos.length * 2) return falhar('texto riscado demais: página fora do padrão');
    const json = JSON.stringify(s.trechos); const h = hash(json); const marcas = marcasDosArtigos(s.trechos); const antes = f.marcas; const primeira = !f.hash;
    f.etag = r.etag; f.modificado = r.modificado; f.conferidoEm = dia(agora); delete f.erro; delete f.erroEm; this.estado.normas[n.id] = f;
    if (h === f.hash) return 'igual';
    f.hash = h; f.lidoEm = dia(agora); f.artigos = s.artigos; f.marcas = marcas;
    await this.o.base.trocarNorma(n.id, s.trechos, f.lidoEm); await this.o.guarda.gravar(`leis:${n.id}`, gzipSync(json));
    if (primeira || !antes) return 'nova';
    const mudou = [...new Set([...Object.keys(marcas), ...Object.keys(antes)])].filter((k) => marcas[k] !== antes[k]);
    if (!mudou.length) return 'igual';
    const m: Mudanca = { norma: n.id, titulo: n.curto, quando: f.lidoEm, artigos: mudou.slice(0, 40), link: n.link }; this.estado.mudancas = [m, ...this.estado.mudancas].slice(0, 200); this.o.base.marca = f.lidoEm; this.o.aoMudar?.(m); return 'mudou';
  }

  /** Uma volta completa, uma norma por vez com pausa. Começa pelas que nunca foram lidas e pelas mais antigas. */
  async volta(): Promise<Record<'nova' | 'igual' | 'mudou' | 'falhou', number>> {
    const c = { nova: 0, igual: 0, mudou: 0, falhou: 0 }; if (this.rodando) return c; this.rodando = true; const falhas: string[] = []; const seguidas = new Map<string, number>();
    try {
      const fila = (this.o.normas ?? NORMAS).filter((n) => n.robo).sort((a, b) => (this.estado.normas[a.id]?.conferidoEm || (a.partida ? '1' : '0')).localeCompare(this.estado.normas[b.id]?.conferidoEm || (b.partida ? '1' : '0')));
      for (const n of fila) {
        const host = new URL(n.link).hostname; if ((seguidas.get(host) ?? 0) >= 4) { c.falhou++; falhas.push(`${n.id} (pulada: ${host} fora do ar)`); continue; } // site fora do ar: não insiste
        this.atual = n.curto; let r: keyof typeof c; try { r = await this.lerNorma(n); } catch (e) { r = 'falhou'; const f = (this.estado.normas[n.id] ??= { hash: '', lidoEm: '', conferidoEm: '', artigos: 0 }); f.erro = String((e as Error)?.message ?? e).slice(0, 160); f.erroEm = this.hoje().toISOString(); }
        c[r]++; if (r === 'falhou') falhas.push(`${n.id} (${this.estado.normas[n.id]?.erro ?? 'sem motivo'})`); seguidas.set(host, r === 'falhou' ? (seguidas.get(host) ?? 0) + 1 : 0); if (r !== 'igual') await this.salvar().catch(() => undefined);
        await dormir(this.o.pausaMs ?? 5_000);
      }
      this.estado.ultimaVolta = this.hoje().toISOString(); await this.salvar(); console.log(`[leis] em dia: ${c.nova} novas, ${c.mudou} mudaram, ${c.igual} iguais, ${c.falhou} falharam${falhas.length ? `: ${falhas.join('; ').slice(0, 1500)}` : ''}`);
    } finally { this.rodando = false; this.atual = ''; }
    return c;
  }
  /** Primeira volta 2 minutos depois de subir; depois 1 vez por dia, de madrugada. */
  agendar(primeiraEmMs = 120_000): () => void {
    let t: NodeJS.Timeout; const marcar = (ms: number) => { t = setTimeout(async () => { await this.volta().catch((e) => console.error('[leis] volta:', (e as Error)?.message)); marcar(ateMadrugada(this.hoje())); }, ms); t.unref?.(); };
    marcar(primeiraEmMs); return () => clearTimeout(t);
  }
}
/** Milissegundos até as 3h40 de Brasília (06h40 UTC). */
export function ateMadrugada(agora: Date): number { const a = new Date(agora); a.setUTCHours(6, 40, 0, 0); if (a.getTime() - agora.getTime() < 60_000) a.setUTCDate(a.getUTCDate() + 1); return a.getTime() - agora.getTime(); }
