// Baixa uma página oficial com educação: só domínio permitido (também no redirecionamento), limite de tamanho e de tempo, "só se mudou".
import { podeAbrir } from './catalogo';

export type Baixado = { estado: 'ok'; corpo: Uint8Array; tipo: string; etag?: string; modificado?: string } | { estado: 'igual' } | { estado: 'falhou'; motivo: string };
export type Buscador = (url: string, init: any) => Promise<Response>;
export const AGENTE_HTTP = 'Mozilla/5.0 (compatible; RumvexLeis/1.0; leitura de paginas publicas)';

/** Página exportada do Word (anexos do RCTE): quase todo o peso é atributo de formatação e imagem embutida. Tira isso pedaço por pedaço, enquanto baixa,
 *  e guarda só a marca de texto riscado, que decide o que está revogado. O <meta> fica inteiro (diz a codificação). Trabalha em bytes 1:1 (latin1). */
export class Enxugador {
  private resto = ''; private olhado = 1; private aspa = ''; // onde parou dentro da etiqueta aberta, para não reler uma imagem grande a cada pedaço
  passar(pedaco: Uint8Array | null): Uint8Array {
    const s = this.resto + (pedaco ? Buffer.from(pedaco.buffer, pedaco.byteOffset, pedaco.length).toString('latin1') : ''); let saida = ''; let pos = 0; this.resto = '';
    while (pos < s.length) {
      const a = s.indexOf('<', pos); if (a < 0) { saida += s.slice(pos); break; } saida += s.slice(pos, a);
      let fim = -1; let aspa = a === 0 ? this.aspa : ''; const de = a === 0 ? this.olhado : a + 1; this.olhado = 1; this.aspa = ''; const letra = /^<\/?[a-z]/i.test(s.slice(a, a + 3));
      if (!letra && a + 3 <= s.length) { saida += '<'; pos = a + 1; continue; } // comentário e afins: segue como texto, o limpador trata
      for (let i = de; i < s.length; i++) { const c = s[i]; if (aspa) { if (c === aspa) aspa = ''; } else if (c === '"' || c === "'") aspa = c; else if (c === '>') { fim = i; break; } }
      if (fim < 0) { if (pedaco) { this.resto = s.slice(a); this.olhado = this.resto.length; this.aspa = aspa; } else saida += s.slice(a); break; }
      const tag = s.slice(a, fim + 1); const nome = /^<\/?[a-z][\w:-]*/i.exec(tag)![0];
      saida += tag.length <= nome.length + 1 || /^<meta$/i.test(nome) ? tag : `${nome}${/line-through/i.test(tag) ? ' style="text-decoration:line-through"' : ''}${/\/>$/.test(tag) ? '/' : ''}>`; pos = fim + 1;
    }
    return Buffer.from(saida, 'latin1');
  }
}

export async function baixar(url: string, o: { etag?: string; modificado?: string; limite?: number; /** Página pesada: enxuga enquanto baixa; o valor é o máximo de bytes que podem vir da rede. */ pesada?: number; tempoMs?: number; buscar?: Buscador } = {}): Promise<Baixado> {
  const buscar = o.buscar ?? (fetch as unknown as Buscador); const limite = o.limite ?? 30 * 1024 * 1024; let atual = url;
  const sinal = AbortSignal.timeout(o.tempoMs ?? (o.pesada ? 300_000 : 90_000));
  try {
    for (let salto = 0; salto < 4; salto++) {
      if (!podeAbrir(atual)) return { estado: 'falhou', motivo: 'endereço fora da lista permitida' };
      const r = await buscar(atual, { redirect: 'manual', signal: sinal, headers: { 'User-Agent': AGENTE_HTTP, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5', 'Accept-Language': 'pt-BR', ...(o.etag ? { 'If-None-Match': o.etag } : {}), ...(o.modificado ? { 'If-Modified-Since': o.modificado } : {}) } });
      if (r.status === 304) return { estado: 'igual' };
      if (r.status >= 300 && r.status < 400) { const l = r.headers.get('location'); await r.body?.cancel().catch(() => undefined); if (!l) return { estado: 'falhou', motivo: `redirecionamento sem destino (${r.status})` }; atual = new URL(l, atual).href.replace(/^http:/, 'https:'); continue; }
      if (r.status !== 200) { await r.body?.cancel().catch(() => undefined); return { estado: 'falhou', motivo: `site respondeu ${r.status}` }; }
      const tipo = r.headers.get('content-type') ?? ''; if (tipo && !/html|xml|text/i.test(tipo)) { await r.body?.cancel().catch(() => undefined); return { estado: 'falhou', motivo: 'não é página de texto' }; }
      if (Number(r.headers.get('content-length') ?? 0) > (o.pesada ?? limite)) { await r.body?.cancel().catch(() => undefined); return { estado: 'falhou', motivo: 'página grande demais' }; }
      const leitor = r.body?.getReader(); if (!leitor) return { estado: 'falhou', motivo: 'sem conteúdo' };
      const partes: Uint8Array[] = []; let total = 0; let rede = 0; const enxuga = o.pesada ? new Enxugador() : null;
      for (;;) { const lido = await leitor.read(); if (lido.done && !enxuga) break; rede += lido.value?.length ?? 0; const value = enxuga ? enxuga.passar(lido.value ?? null) : lido.value!; total += value.length; if (total > limite || rede > (o.pesada ?? limite)) { await leitor.cancel().catch(() => undefined); return { estado: 'falhou', motivo: 'página grande demais' }; } partes.push(value); if (lido.done) break; }
      const corpo = new Uint8Array(total); let p = 0; for (const x of partes) { corpo.set(x, p); p += x.length; }
      return { estado: 'ok', corpo, tipo, etag: r.headers.get('etag') ?? undefined, modificado: r.headers.get('last-modified') ?? undefined };
    }
    return { estado: 'falhou', motivo: 'redirecionamentos demais' };
  } catch (e) { const causa = (e as any)?.cause?.code ?? (e as any)?.cause?.message; const m = `${String((e as Error)?.message ?? e)}${causa ? ` (${String(causa).slice(0, 60)})` : ''}`; return { estado: 'falhou', motivo: /CONNECT_TIMEOUT|ETIMEDOUT/i.test(m) ? 'o site não aceitou a conexão do servidor' : /abort|timeout/i.test(m) ? 'o site demorou demais' : m.slice(0, 120) }; }
}
