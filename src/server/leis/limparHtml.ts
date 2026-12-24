// HTML oficial → parágrafos limpos. Texto riscado (revogado/redação antiga no Planalto) NÃO passa: nunca pode responder como vigente.
// O texto de site é DADO: scripts, estilos e comentários são descartados e nada daqui é executado.

const ENTIDADES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ordm: 'º', ordf: 'ª', deg: '°', sect: '§', ndash: '–', mdash: '—', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…', middot: '·', bull: '•', laquo: '«', raquo: '»', cent: '¢', pound: '£', sup1: '¹', sup2: '²', sup3: '³', frac12: '½', frac14: '¼', times: '×', shy: '', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', agrave: 'à', acirc: 'â', ecirc: 'ê', ocirc: 'ô', atilde: 'ã', otilde: 'õ', ccedil: 'ç', uuml: 'ü', ntilde: 'ñ', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Agrave: 'À', Acirc: 'Â', Ecirc: 'Ê', Ocirc: 'Ô', Atilde: 'Ã', Otilde: 'Õ', Ccedil: 'Ç', Uuml: 'Ü' };
export function decodificarEntidades(t: string): string {
  return t.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]{1,8});?/gi, (tudo, e: string) => {
    if (e[0] === '#') { const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 8 && n < 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? (n === 150 ? '–' : n === 151 ? '—' : n === 147 ? '“' : n === 148 ? '”' : n === 145 ? '‘' : n === 146 ? '’' : String.fromCodePoint(n)) : ' '; }
    return ENTIDADES[e] ?? tudo;
  });
}

/** Descobre a codificação: cabeçalho → <meta> → UTF-8 válido → windows-1252 (páginas antigas do Planalto e da SEFAZ-GO). */
export function decodificar(b: Uint8Array, tipo = ''): string {
  const cabeca = new TextDecoder('latin1').decode(b.subarray(0, 4096));
  const dito = (/charset\s*=\s*["']?([\w-]+)/i.exec(tipo)?.[1] || /charset\s*=\s*["']?([\w-]+)/i.exec(cabeca)?.[1] || '').toLowerCase();
  const latin = /^(iso-?8859-?1|windows-?1252|latin-?1|us-ascii)$/.test(dito);
  if (!latin) { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { /* não é UTF-8 de verdade */ } }
  return new TextDecoder('windows-1252').decode(b);
}

const BLOCO = new Set(['p', 'div', 'br', 'tr', 'li', 'ul', 'ol', 'table', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'article', 'section', 'dd', 'dt', 'hr', 'center', 'title']);
const VAZIA = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'col', 'area', 'base', 'wbr', 'source']);
const PULA = new Set(['script', 'style', 'noscript', 'svg', 'nav', 'footer', 'select', 'textarea', 'button', 'iframe', 'object', 'xml']);
const TEM_MARCA = /^\s*(["“”'‘]?\s*Art\.? ?\d|§|Par[aá]grafo [uú]nico|[IVXLCDM]+(-[A-Z]+)? ?[-–.]|[a-z]\))/;

export type Limpo = { paragrafos: string[]; riscados: number };
const respirar = () => new Promise<void>((ok) => setImmediate(ok));

export async function limparHtml(html: string): Promise<Limpo> {
  const paragrafos: string[] = []; let riscados = 0;
  const pilha: { tag: string; risca: boolean }[] = []; let riscando = 0;
  let texto = ''; let riscado = '';
  const fechar = () => {
    const vivo = decodificarEntidades(texto).replace(/\s+/g, ' ').trim(); const morto = decodificarEntidades(riscado).replace(/\s+/g, ' ').trim();
    texto = ''; riscado = '';
    if (morto) riscados++;
    if (!vivo) return;
    // "II -" riscado e o resto solto: sobra de redação antiga mal riscada no site.
    if (morto && TEM_MARCA.test(morto) && !TEM_MARCA.test(vivo) && !/^\(/.test(vivo)) return;
    if (morto && /^\((Reda[cç][aã]o|Inclu[ií]d|Vide)/.test(vivo) && !TEM_MARCA.test(vivo)) return; // só sobrou a nota do texto riscado
    paragrafos.push(vivo);
  };
  const re = /<!--[\s\S]*?-->|<!\[[^>]*>|<\?[^>]*>|<!doctype[^>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
  let pos = 0; let marco = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const solto = html.slice(pos, m.index); if (solto) { if (riscando) riscado += solto; else texto += solto; }
    pos = re.lastIndex;
    const tag = (m[2] || '').toLowerCase(); if (!tag) continue;
    if (!m[1] && PULA.has(tag)) { // pula até fechar
      const fim = html.toLowerCase().indexOf(`</${tag}`, pos); if (fim < 0) { if (tag === 'script' || tag === 'style') { pos = html.length; break; } continue; }
      const maior = html.indexOf('>', fim); pos = maior < 0 ? html.length : maior + 1; re.lastIndex = pos; continue;
    }
    if (BLOCO.has(tag)) fechar(); else if ((tag === 'td' || tag === 'th') && m[1] && texto.trim()) texto += ' | ';
    if (m[1]) {
      for (let i = pilha.length - 1; i >= 0 && i >= pilha.length - 60; i--) if (pilha[i].tag === tag) { for (const x of pilha.splice(i)) if (x.risca) riscando--; break; }
    } else if (!VAZIA.has(tag) && !/\/\s*$/.test(m[3] || '')) {
      const risca = tag === 'strike' || tag === 's' || tag === 'del' || /text-decoration[^;"']*line-through/i.test(m[3] || '');
      pilha.push({ tag, risca }); if (risca) riscando++;
      if (pilha.length > 4000) pilha.splice(0, 2000).forEach((x) => { if (x.risca) riscando--; });
    }
    if (pos - marco > 200_000) { marco = pos; await respirar(); }
  }
  texto += html.slice(pos); fechar();
  return { paragrafos: paragrafos.map((p) => p.replace(/( \| )+$/, '').trim()).filter(Boolean), riscados };
}
