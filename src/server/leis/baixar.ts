// Baixa uma página oficial com educação: só domínio permitido (também no redirecionamento), limite de tamanho e de tempo, "só se mudou".
import { podeAbrir } from './catalogo';

export type Baixado = { estado: 'ok'; corpo: Uint8Array; tipo: string; etag?: string; modificado?: string } | { estado: 'igual' } | { estado: 'falhou'; motivo: string };
export type Buscador = (url: string, init: any) => Promise<Response>;
export const AGENTE_HTTP = 'Mozilla/5.0 (compatible; RumvexLeis/1.0; leitura de paginas publicas)';

export async function baixar(url: string, o: { etag?: string; modificado?: string; limite?: number; tempoMs?: number; buscar?: Buscador } = {}): Promise<Baixado> {
  const buscar = o.buscar ?? (fetch as unknown as Buscador); const limite = o.limite ?? 30 * 1024 * 1024; let atual = url;
  const sinal = AbortSignal.timeout(o.tempoMs ?? 90_000);
  try {
    for (let salto = 0; salto < 4; salto++) {
      if (!podeAbrir(atual)) return { estado: 'falhou', motivo: 'endereço fora da lista permitida' };
      const r = await buscar(atual, { redirect: 'manual', signal: sinal, headers: { 'User-Agent': AGENTE_HTTP, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5', 'Accept-Language': 'pt-BR', ...(o.etag ? { 'If-None-Match': o.etag } : {}), ...(o.modificado ? { 'If-Modified-Since': o.modificado } : {}) } });
      if (r.status === 304) return { estado: 'igual' };
      if (r.status >= 300 && r.status < 400) { const l = r.headers.get('location'); await r.body?.cancel().catch(() => undefined); if (!l) return { estado: 'falhou', motivo: `redirecionamento sem destino (${r.status})` }; atual = new URL(l, atual).href.replace(/^http:/, 'https:'); continue; }
      if (r.status !== 200) { await r.body?.cancel().catch(() => undefined); return { estado: 'falhou', motivo: `site respondeu ${r.status}` }; }
      const tipo = r.headers.get('content-type') ?? ''; if (tipo && !/html|xml|text/i.test(tipo)) { await r.body?.cancel().catch(() => undefined); return { estado: 'falhou', motivo: 'não é página de texto' }; }
      if (Number(r.headers.get('content-length') ?? 0) > limite) { await r.body?.cancel().catch(() => undefined); return { estado: 'falhou', motivo: 'página grande demais' }; }
      const leitor = r.body?.getReader(); if (!leitor) return { estado: 'falhou', motivo: 'sem conteúdo' };
      const partes: Uint8Array[] = []; let total = 0;
      for (;;) { const { done, value } = await leitor.read(); if (done) break; total += value.length; if (total > limite) { await leitor.cancel().catch(() => undefined); return { estado: 'falhou', motivo: 'página grande demais' }; } partes.push(value); }
      const corpo = new Uint8Array(total); let p = 0; for (const x of partes) { corpo.set(x, p); p += x.length; }
      return { estado: 'ok', corpo, tipo, etag: r.headers.get('etag') ?? undefined, modificado: r.headers.get('last-modified') ?? undefined };
    }
    return { estado: 'falhou', motivo: 'redirecionamentos demais' };
  } catch (e) { const causa = (e as any)?.cause?.code ?? (e as any)?.cause?.message; const m = `${String((e as Error)?.message ?? e)}${causa ? ` (${String(causa).slice(0, 60)})` : ''}`; return { estado: 'falhou', motivo: /abort|timeout/i.test(m) ? 'o site demorou demais' : m.slice(0, 120) }; }
}
