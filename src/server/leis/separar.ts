// Parágrafos de uma norma → trechos por artigo (com parágrafos e incisos). Redação antiga fica FORA; nada é reescrito, só cortado.

export type Estilo = 'planalto' | 'go' | 'cgsn' | 'texto';
/** a = artigo ("134", "18-A", "cl. 7"); g = parte (ex.: "ADCT", "Anexo I"); c = começo do artigo quando o trecho é continuação. */
export type Trecho = { a: string; g: string; t: string; c?: string };
export type Separado = { trechos: Trecho[]; artigos: number; antigos: number; semTexto: string[] };

const MAX = 1300;
const RE_ART = /^Art(?:\.|igo)? ?(\d{1,3}(?:\.\d{3})*|\d+)\s*[ºo°]?\.?((?:\s?-\s?[A-Z]{1,2}(?![a-zà-ú]))?)(?=[\s.,:–-]|$)/;
const RE_CLAUSULA = /^Cl[aá]usula ([a-zé]+(?:[ -][a-zé]+){0,2}?)(?:-([A-Z]))? (?=[A-ZÀ-Ú])/;
const ORDINAIS: Record<string, number> = { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, sexta: 6, setima: 7, oitava: 8, nona: 9, decima: 10, vigesima: 20, trigesima: 30 };
const numeroClausula = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[ -]/).reduce((n, p) => n + (ORDINAIS[p] ?? 0), 0);
const NIVEIS: [number, RegExp][] = [[1, /^(§+ ?\d+[ºo°]?(?:\s?-\s?[A-Z]{1,2}\b)?|Par[aá]grafo [uú]nico)/i], [2, /^([IVXLCDM]+(?:-[A-Z]{1,2})?) ?[-–—.](?= |$)/], [3, /^([a-z]{1,2}) ?\)/], [4, /^(\d+(?:\.\d+)*) ?[.)–-](?= )/]];
const TITULO = /^(LIVRO|T[IÍ]TULO|CAP[IÍ]TULO|SE[CÇ][AÃ]O|SUBSE[CÇ][AÃ]O|PARTE)\b/i;
const PARTE = /^(ANEXO|AP[EÊ]NDICE)\b[^.;:]{0,90}$/i;
const ADCT = /^ATO DAS DISPOSI[CÇ][OÕ]ES CONSTITUCIONAIS TRANSIT[OÓ]RIAS$/i;

type Unidade = { caminho: string; nivel: number; t: string; velha: boolean; soCaput?: boolean };
type Grupo = { art: string; parte: string; bloco: number; un: Unidade[] };

const mesmoComeco = (x: string, y: string) => { const f = (s: string) => s.toLowerCase().replace(/^no caso d[ea] /, 'caso ').slice(0, 24); return f(x) === f(y); };
const SECAO = /^(D[aoe]s?|Disposi[cç][oõ]es|Normas) [A-ZÀ-Ú0-9][^.;:]{3,150}$/;

const dataCurta = (s: string): number => { const m = /(\d{1,2})[./](\d{1,2})[./](\d{2,4})/.exec(s); if (!m) return NaN; const a = +m[3]; return Date.UTC(a < 100 ? (a > 50 ? 1900 + a : 2000 + a) : a, +m[2] - 1, +m[1]); };
/** Fim da vigência escrito no próprio texto ("vigência de 01.01.98 a 27.10.09"). */
export function fimDaVigencia(p: string): number | null {
  const m = /vig[eê]ncia\s*:?\s*(?:de\s*)?\d{1,2}[ºo°]?[./]\d{1,2}[./]\d{2,4}\s*(?:a|à|at[eé])\s*(\d{1,2}[./]\d{1,2}[./]\d{2,4})/i.exec(p);
  return m ? dataCurta(m[1]) : fimMalEscrito(p);
}
/** O site da SEFAZ-GO às vezes esquece o "a" entre as datas ("vigência: 01.01.01 31.12.15") ou escreve ". a" e "s". Só vale colado no fecho do parêntese. */
export function fimMalEscrito(p: string): number | null {
  const m = /vig[eê]ncia\s*:?\s*(?:de\s*)?\d{1,2}[./]\d{1,2}[./]\d{2,4}(?:\s+|\.\s*a\s+|\s+s\s+)(\d{1,2}[./]\d{1,2}[./]\d{2,4})\s*\)?\s*$/i.exec(p); return m ? dataCurta(m[1]) : null;
}

export function separar(paragrafos: string[], estilo: Estilo, hoje = Date.now()): Separado {
  const go = estilo === 'go'; const comVersoes = go || estilo === 'cgsn';
  const grupos: Grupo[] = []; let g: Grupo = { art: '', parte: '', bloco: 0, un: [] }; grupos.push(g);
  let parte = ''; let bloco = 0; let ultimo = 0; let aspas = 0; let nota: 'tudo' | 'caput' | '' = ''; let antigos = 0; let pulou = false; const semTexto: string[] = [];
  const atual: string[] = ['', '', '', '', ''];
  const novoGrupo = (art: string) => { g = { art, parte, bloco, un: [] }; grupos.push(g); atual.fill(''); };
  const envelhecer = (u: Unidade) => { if (!u.velha) { u.velha = true; antigos++; } };

  for (let i = 0; i < paragrafos.length; i++) {
    let p = paragrafos[i].replace(/\s*(import_export|date_range|expand_less)\s*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!p) continue;
    if (go && /^(§ ?\d+[ºo°]?(-[A-Z])?|Par[aá]grafo [uú]nico|[IVXLCDM]+(-[A-Z])?|\d{1,3}[ºo]?(-?[A-Z])?)$/i.test(p)) continue; // índice clicável da página
    if (go) {
      if (/^[a-z](\.[a-z])? ?[-–] ?(\d+,\d+ ?%|N[aã]o houve corre[cç][aã]o)/i.test(p) && !/a partir de/i.test(p)) continue; // histórico de correção de valores
      if (/^\d?\.? ?NOTAS?\s?:?\s*$/i.test(p) || /^(\d\. ?)?(NOTAS?\s?:?\s*)?(\d\. ?)?Reda[cç][aã]o (com|sem) ?-? ?vig/i.test(p)) {
        const fim = fimDaVigencia(p); const ult = g.un[g.un.length - 1];
        if (pulou) { pulou = false; continue; } // a nota é do título que ficou de fora
        if (ult && (/sem ?-? ?vig[eê]ncia/i.test(p) || (fim !== null && fim < hoje))) { envelhecer(ult); if (ult.nivel === 0) ult.soCaput = true; }
        continue;
      }
      if (/^(fica )?(conferida|acrescid[oa]s?|revogad[oa]s?|renumerad[oa]s?|revigorad[oa]s?|dada nova|restabelecid[oa])\b/i.test(p) && /\b(art|§|inciso|al[ií]nea|item|anexo|ap[eê]ndice|cap[ií]tulo|se[cç][aã]o|par[aá]grafo|t[ií]tulo|caput|nota|tabela)/i.test(p) && /(vig[eê]ncia|lei|decreto|dec\.)/i.test(p) && p.length < 420) {
        nota = /caput/i.test(p) ? 'caput' : 'tudo'; continue;
      }
      if (/clique aqui|clicar em seu n[uú]mero/i.test(p) && p.length < 160) continue;
    }
    if (estilo === 'cgsn') {
      if (/^\[?(Multivigente|Hist[oó]rico)/i.test(p)) continue;
      if (/^\[(Vide|Incluíd|Reda[cç])/.test(p) && g.un.length && !/^\[Reda/.test(p)) { g.un[g.un.length - 1].t += ` ${p}`; continue; }
    }
    // Aspas: dentro de uma citação ("Art. 71. ...") o artigo citado não abre artigo novo.
    const art = RE_ART.exec(p); const cl = !art && RE_CLAUSULA.exec(p);
    const num = art ? parseInt(art[1].replace(/\./g, ''), 10) : cl ? numeroClausula(cl[1]) : 0;
    const abre = (p.match(/“/g) || []).length; const fecha = (p.match(/”/g) || []).length;
    if ((art || cl) && num && !(aspas > 0 && num !== ultimo + 1)) {
      aspas = 0; pulou = false;
      const rotulo = art ? `${num}${art[2].replace(/\s/g, '').toUpperCase()}` : `cl. ${num}${cl && cl[2] ? `-${cl[2]}` : ''}`;
      if (num === 1 && !(art && art[2]) && ultimo >= (comVersoes ? 3 : 1) && !(comVersoes && g.art === '1')) { bloco++; }
      if (comVersoes && rotulo === g.art && g.bloco === bloco) {
        const soCaput = nota !== 'tudo';
        for (const u of g.un) if (soCaput ? u.nivel === 0 : true) envelhecer(u);
        atual.fill('');
      } else novoGrupo(rotulo);
      g.un.push({ caminho: 'art', nivel: 0, t: p, velha: estilo === 'cgsn' && /\[Revogado\(a\)/.test(p) || go && (fimDaVigencia(p.slice(-160)) ?? Infinity) < hoje });
      ultimo = num; nota = ''; aspas = Math.max(0, abre - fecha); continue;
    }
    aspas = Math.max(0, aspas + abre - fecha);
    if (ADCT.test(p)) { parte = 'ADCT'; bloco++; ultimo = 0; novoGrupo(''); continue; }
    if (PARTE.test(p) && p.length < 100 && !aspas) { parte = p.slice(0, 80).replace(/\s*\(.*$/, ''); if (estilo !== 'go') { bloco++; ultimo = 0; } novoGrupo(''); continue; }
    if (TITULO.test(p) && p.length < 160) { nota = ''; pulou = true; continue; }
    if (g.art && p.length < 140 && p === p.toUpperCase() && /[A-ZÀ-Ú]{4}/.test(p) && !/^§|^[IVX]+ ?[-–]|^[A-Z]\)/.test(p)) { pulou = true; continue; } // nome de capítulo/seção
    if (g.art && SECAO.test(p) && !aspas) { nota = ''; pulou = true; continue; }
    pulou = false;
    let nivel = 5; let marca = '';
    for (const [n, re] of NIVEIS) { const m = re.exec(p); if (m) { nivel = n; marca = m[1].replace(/\s/g, '').toLowerCase(); break; } }
    if (nivel === 5) { g.un.push({ caminho: '', nivel, t: p, velha: go && (fimDaVigencia(p.slice(-160)) ?? Infinity) < hoje }); continue; }
    atual[nivel] = marca; for (let k = nivel + 1; k < 5; k++) atual[k] = '';
    const caminho = atual.slice(1, nivel + 1).join('/');
    if (comVersoes && g.art && nivel < 4) {
      const antes = g.un.filter((u) => u.caminho === caminho);
      if (antes.length && (go ? nota !== '' : true)) for (const u of g.un) if (u.caminho === caminho || (nota !== 'caput' && go && u.caminho.startsWith(`${caminho}/`))) envelhecer(u);
    } else if (!comVersoes && g.un.length) {
      // sobra de redação antiga sem a marca ("no caso da...", seguida de "II - no caso da..."): fica a que tem a marca
      const ant = g.un[g.un.length - 1]; const corpo = p.replace(NIVEIS[nivel - 1][1], '').trim();
      const antes = g.un[g.un.length - 2]?.t ?? '.';
      if (ant.nivel === 5 && (corpo.length > 40 && mesmoComeco(ant.t, corpo) || (ant.t.length > 60 || /^[a-zà-ú]/.test(ant.t) && ant.t.length > 30) && !/^(Pena|\(|“|Onde|Em que)/.test(ant.t) && /([.;:)]|e|ou|efeitos?|Vig[eê]ncia)$/.test(antes) && /\((Reda[cç][aã]o|Inclu)/.test(p))) envelhecer(ant);
    }
    const propria = go && (fimDaVigencia(p.slice(-160)) ?? Infinity) < hoje || estilo === 'cgsn' && /\[Revogado\(a\)/.test(p);
    g.un.push({ caminho, nivel, t: p, velha: propria }); if (propria) antigos++;
    nota = '';
  }

  // Mesmo artigo repetido adiante no mesmo bloco (capítulo refeito): vale o último.
  if (go) { const vistos = new Set<string>(); for (let i = grupos.length - 1; i >= 0; i--) { const x = grupos[i]; if (!x.art) continue; const k = `${x.bloco}|${x.parte}|${x.art}`; if (vistos.has(k)) x.un.forEach(envelhecer); else if (x.un.some((u) => !u.velha)) vistos.add(k); } }
  // Inciso/parágrafo dado como vencido mas com alíneas vigentes e sem substituto no texto oficial: o último cabeçalho volta, senão a alínea fica solta.
  if (go) for (const x of grupos) for (let i = x.un.length - 1; i >= 0; i--) {
    const u = x.un[i]; if (!u.velha || u.nivel < 1 || u.nivel > 2 || x.un.some((y) => !y.velha && y.caminho === u.caminho)) continue;
    if (x.un.slice(i + 1).some((y) => !y.velha && y.caminho.startsWith(`${u.caminho}/`))) u.velha = false;
  }
  // Bloco com mais artigos = corpo da norma; os outros levam o nome da parte.
  const porBloco = new Map<number, number>(); for (const x of grupos) if (x.art) porBloco.set(x.bloco, (porBloco.get(x.bloco) ?? 0) + 1);
  const principal = [...porBloco].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const trechos: Trecho[] = []; const arts = new Set<string>();
  for (const x of grupos) {
    const rotulo = x.parte || (x.bloco === principal || !x.art ? '' : x.bloco < principal ? 'ato de aprovação' : 'anexo');
    const vivas = x.un.filter((u) => !u.velha);
    if (x.art) arts.add(`${x.bloco}|${x.art}`);
    if (!vivas.length) { if (x.art && x.un.length) semTexto.push(x.art); if (x.art && x.un.length && !go) trechos.push({ a: x.art, g: rotulo, t: `Art. ${x.art}: sem redação vigente no texto oficial guardado (revogado).` }); continue; }
    const caput = (x.un.find((u) => u.nivel === 0 && !u.velha) ?? vivas[0]).t;
    let buf = ''; let ctx = ''; let primeiro = true; let pai = '';
    const soltar = () => { const t = buf.trim(); if (t.length > 25 || (x.art && t)) trechos.push({ a: x.art, g: rotulo, t, ...(ctx ? { c: ctx } : {}) }); buf = ''; primeiro = false; };
    for (const u of vivas) {
      if (buf && buf.length + u.t.length > MAX) { soltar(); ctx = x.art ? [caput.slice(0, 220), u.nivel > 1 && pai ? pai.slice(0, 140) : ''].filter(Boolean).join(' … ') : ''; }
      if (u.nivel === 1) pai = u.t; else if (u.nivel === 0) pai = '';
      if (u.t.length <= MAX * 1.6) buf += (buf ? '\n' : '') + u.t;
      else for (let k = 0; k < u.t.length; k += MAX) { if (buf) soltar(); buf = u.t.slice(k, k + MAX); if (!primeiro && x.art) ctx = caput.slice(0, 220); }
    }
    soltar();
  }
  return { trechos: trechos.filter((t) => t.t), artigos: arts.size, antigos, semTexto: [...new Set(semTexto)].filter((a) => !trechos.some((t) => t.a === a && !/^Art\. \S+: sem reda/.test(t.t))) };
}

/** Texto puro guardado → parágrafos. O pacote da SEFAZ-GO quebra a linha no meio do parágrafo: parágrafo novo começa com espaço. */
export function paragrafosDoTexto(bruto: string, estilo: Estilo): string[] {
  const t = bruto.replace(/\r/g, '');
  return (estilo === 'go' ? t.split(/\n(?=[ \t])/) : t.split('\n')).map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
}
