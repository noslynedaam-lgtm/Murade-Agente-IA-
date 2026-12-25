// Índice de busca leve: listas invertidas compactadas (varint) + dicionário ordenado + textos em blocos comprimidos.
// Um "segmento" pode vir do arquivo embutido (textos lidos do disco só quando precisa) ou ser montado na memória (norma baixada pelo robô).
import fs from 'node:fs';
import { deflateRawSync, inflateRawSync, gunzipSync, gzipSync } from 'node:zlib';
import { palavras } from './texto';
import { fimMalEscrito, type Trecho } from './separar';

/** n = id da norma; t = título; l = link oficial; e = data da leitura (AAAA-MM-DD); p = peso; r = área; s = assunto; k = tipo. */
export type DocIndice = { n: string; t: string; l: string; e: string; p: number; r: string; s: string; k: 'norma' | 'ficha' | 'base' };
export type TrechoCompleto = Trecho & { doc: DocIndice };

const POR_BLOCO = 24;
type Cabeca = { v: 1; gerado: string; docs: DocIndice[]; arts: string[]; partes: string[]; n: number; media: number; termos: number; blocos: number[]; tamanhos: { dic: number; dicPos: number; post: number; postPos: number } };

export class Segmento {
  readonly docs: DocIndice[]; readonly n: number; readonly media: number; readonly gerado: string;
  readonly vivos: Uint8Array; // documento vivo (0 = substituído por versão mais nova)
  private porArtigo: Map<number, number[]> | null = null;
  constructor(
    private cab: Cabeca, readonly docDe: Uint16Array, private artDe: Uint16Array, private parteDe: Uint16Array, readonly tam: Uint16Array,
    private dic: Buffer, private dicPos: Uint32Array, private post: Buffer, private postPos: Uint32Array,
    private lerTexto: (ini: number, fim: number) => Buffer,
  ) { this.docs = cab.docs; this.n = cab.n; this.media = cab.media; this.gerado = cab.gerado; this.vivos = new Uint8Array(cab.docs.length).fill(1); }

  /** Posição do termo no dicionário (busca binária em bytes) ou -1. */
  achar(termo: string): number {
    const alvo = Buffer.from(termo); let a = 0; let b = this.dicPos.length - 2;
    while (a <= b) { const m = (a + b) >> 1; const c = this.dic.compare(alvo, 0, alvo.length, this.dicPos[m], this.dicPos[m + 1]); if (c === 0) return m; if (c < 0) a = m + 1; else b = m - 1; }
    return -1;
  }
  /** Quantos trechos têm o termo (1º número da lista). */
  quantos(i: number): number { return lerVar(this.post, { p: this.postPos[i] }); }
  /** Percorre (trecho, vezes) do termo. */
  percorrer(i: number, f: (trecho: number, vezes: number) => void) {
    const c = { p: this.postPos[i] }; const n = lerVar(this.post, c); let t = 0;
    for (let k = 0; k < n; k++) { const v = lerVar(this.post, c); t += v >>> 1; f(t, v & 1 ? lerVar(this.post, c) : 1); }
  }
  artigo(t: number): string { return this.cab.arts[this.artDe[t]]; }
  parte(t: number): string { return this.cab.partes[this.parteDe[t]]; }
  private ultimoBloco = -1; private ultimos: [string, string][] = [];
  texto(t: number): TrechoCompleto {
    const b = Math.floor(t / POR_BLOCO);
    if (b !== this.ultimoBloco) { this.ultimos = JSON.parse(inflateRawSync(this.lerTexto(this.cab.blocos[b], this.cab.blocos[b + 1])).toString('utf8')); this.ultimoBloco = b; }
    const [bruto, c] = this.ultimos[t % POR_BLOCO]; const doc = this.docs[this.docDe[t]];
    // Goiás embutido: linha com fim de vigência mal escrito no site ficou como vigente quando a partida foi gerada; sai na leitura.
    let x = bruto; if (/^(r?cte|go:)/.test(doc.n) && /vig[eê]ncia/i.test(bruto)) { const l = bruto.split('\n'); const boas = l.filter((k) => (fimMalEscrito(k.slice(-160)) ?? Infinity) >= Date.now()); if (boas.length < l.length) x = boas.join('\n') || 'Redação sem vigência no texto oficial guardado.'; }
    return { a: this.artigo(t), g: this.parte(t), t: x, ...(c ? { c } : {}), doc };
  }
  /** Trechos de um artigo de um documento, na ordem. */
  doArtigo(doc: number, art: string): number[] {
    if (!this.porArtigo) { this.porArtigo = new Map(); for (let t = 0; t < this.n; t++) if (this.artDe[t]) { const k = this.docDe[t] * 65536 + this.artDe[t]; const l = this.porArtigo.get(k); if (l) l.push(t); else this.porArtigo.set(k, [t]); } }
    const alvo = art.toUpperCase().replace(/^CL\. ?/, 'cl. '); const de = (x: string) => { const i = this.cab.arts.indexOf(x); return i > 0 ? this.porArtigo!.get(doc * 65536 + i) ?? [] : []; };
    let l = de(alvo); if (!l.length && /^\d/.test(alvo)) l = de(`cl. ${alvo}`); // convênio: cláusula
    return l.filter((t) => !this.parte(t)).concat(l.filter((t) => this.parte(t)));
  }
  bytes(): number { return this.dic.length + this.dicPos.byteLength + this.post.length + this.postPos.byteLength + this.docDe.byteLength * 4 + this.cab.blocos.length * 8; }
}

function lerVar(b: Buffer, c: { p: number }): number { let v = 0; let s = 0; for (;;) { const x = b[c.p++]; v |= (x & 127) << s; if (x < 128) return v >>> 0; s += 7; } }
class Escritor { b = Buffer.alloc(4096); p = 0;
  var(v: number) { if (this.p + 6 > this.b.length) { const n = Buffer.alloc(this.b.length * 2); this.b.copy(n); this.b = n; } while (v > 127) { this.b[this.p++] = (v & 127) | 128; v >>>= 7; } this.b[this.p++] = v; }
  fim() { return Buffer.from(this.b.subarray(0, this.p)); } }

export type Montado = { cab: Cabeca; nums: Buffer; dic: Buffer; dicPos: Uint32Array; post: Buffer; postPos: Uint32Array; textos: Buffer };
const respirar = () => new Promise<void>((ok) => setImmediate(ok));

/** Monta o índice. Assíncrono: devolve a vez ao servidor a cada 200 trechos (não trava o atendimento). */
export async function montar(entradas: { doc: DocIndice; trechos: Trecho[] }[], gerado: string): Promise<Montado> {
  const docs = entradas.map((e) => e.doc); const n = entradas.reduce((s, e) => s + e.trechos.length, 0);
  if (docs.length > 65535) throw new Error('Documentos demais para um segmento.');
  const docDe = new Uint16Array(n); const artDe = new Uint16Array(n); const parteDe = new Uint16Array(n); const tam = new Uint16Array(n);
  const arts = new Map<string, number>([['', 0]]); const partes = new Map<string, number>([['', 0]]);
  const listas = new Map<string, number[]>(); const blocos = [0]; const pedacos: Buffer[] = []; let bloco: [string, string][] = []; let pos = 0; let soma = 0; let t = 0;
  const soltar = () => { if (!bloco.length) return; const z = deflateRawSync(JSON.stringify(bloco), { level: 9 }); pedacos.push(z); pos += z.length; blocos.push(pos); bloco = []; };
  const idx = (m: Map<string, number>, k: string) => { let i = m.get(k); if (i === undefined) { i = m.size; m.set(k, i); } return i; };
  for (let d = 0; d < entradas.length; d++) for (const x of entradas[d].trechos) {
    const conta = new Map<string, number>(); const ps = palavras(x.t); for (const p of ps) conta.set(p, (conta.get(p) ?? 0) + 1);
    for (const p of new Set(palavras(`${x.c ?? ''} ${x.g}`))) if (!conta.has(p)) conta.set(p, 1);
    docDe[t] = d; artDe[t] = idx(arts, x.a); parteDe[t] = idx(partes, x.g); tam[t] = Math.min(65535, ps.length + 4); soma += tam[t];
    for (const [p, v] of conta) { const l = listas.get(p); if (l) l.push(t, v); else listas.set(p, [t, v]); }
    bloco.push([x.t, x.c ?? '']); if (bloco.length === POR_BLOCO) soltar();
    if (++t % 200 === 0) await respirar();
  }
  soltar();
  const termos = [...listas.keys()].map((k) => Buffer.from(k)).sort(Buffer.compare);
  const dicPos = new Uint32Array(termos.length + 1); const postPos = new Uint32Array(termos.length + 1); const w = new Escritor(); let dp = 0;
  for (let i = 0; i < termos.length; i++) {
    dicPos[i] = dp; dp += termos[i].length; postPos[i] = w.p; const l = listas.get(termos[i].toString())!; w.var(l.length / 2); let ant = 0;
    for (let k = 0; k < l.length; k += 2) { const dif = l[k] - ant; ant = l[k]; w.var(dif * 2 + (l[k + 1] > 1 ? 1 : 0)); if (l[k + 1] > 1) w.var(l[k + 1]); }
    if (i % 5000 === 4999) await respirar();
  }
  dicPos[termos.length] = dp; postPos[termos.length] = w.p;
  const nums = Buffer.concat([docDe, artDe, parteDe, tam].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)));
  const dic = Buffer.concat(termos); const post = w.fim();
  return { cab: { v: 1, gerado, docs, arts: [...arts.keys()], partes: [...partes.keys()], n, media: n ? soma / n : 1, termos: termos.length, blocos, tamanhos: { dic: dic.length, dicPos: dicPos.byteLength, post: post.length, postPos: postPos.byteLength } }, nums, dic, dicPos, post, postPos, textos: Buffer.concat(pedacos) };
}

const u16 = (b: Buffer, ini: number, n: number) => { const a = new Uint16Array(n); Buffer.from(a.buffer).set(b.subarray(ini, ini + n * 2)); return a; };
const u32 = (b: Buffer) => { const a = new Uint32Array(b.length / 4); Buffer.from(a.buffer).set(b); return a; };
export function abrirMontado(m: Montado, lerTexto?: (ini: number, fim: number) => Buffer): Segmento {
  const n = m.cab.n; const q = (i: number) => u16(m.nums, i * n * 2, n);
  return new Segmento(m.cab, q(0), q(1), q(2), q(3), m.dic, m.dicPos, m.post, m.postPos, lerTexto ?? ((a, b) => m.textos.subarray(a, b)));
}

/** Grava o índice (carregado inteiro) e os textos (lidos por pedaço) em dois arquivos. */
export function gravarArquivos(m: Montado, prefixo: string) {
  const cab = Buffer.from(JSON.stringify(m.cab)); const t = Buffer.alloc(4); t.writeUInt32LE(cab.length);
  const b32 = (a: Uint32Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
  fs.writeFileSync(`${prefixo}-indice.bin.gz`, gzipSync(Buffer.concat([t, cab, m.nums, m.dic, b32(m.dicPos), m.post, b32(m.postPos)]), { level: 9 }));
  fs.writeFileSync(`${prefixo}-textos.bin`, m.textos);
}
export function abrirArquivos(prefixo: string): Segmento {
  const b = gunzipSync(fs.readFileSync(`${prefixo}-indice.bin.gz`)); const tc = b.readUInt32LE(0); const cab = JSON.parse(b.subarray(4, 4 + tc).toString('utf8')) as Cabeca;
  if (cab.v !== 1) throw new Error('Versão do índice de leis desconhecida.');
  let p = 4 + tc; const pega = (n: number) => { const x = Buffer.from(b.subarray(p, p + n)); p += n; return x; };
  const nums = pega(cab.n * 8); const dic = pega(cab.tamanhos.dic); const dicPos = u32(pega(cab.tamanhos.dicPos)); const post = pega(cab.tamanhos.post); const postPos = u32(pega(cab.tamanhos.postPos));
  const fd = fs.openSync(`${prefixo}-textos.bin`, 'r');
  return abrirMontado({ cab, nums, dic, dicPos, post, postPos, textos: Buffer.alloc(0) }, (ini, fim) => { const x = Buffer.alloc(fim - ini); fs.readSync(fd, x, 0, x.length, ini); return x; });
}
