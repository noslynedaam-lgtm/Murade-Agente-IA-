// Lista FIXA das normas da base: endereço oficial confirmado, apelidos, área e de onde vem o texto.
// Regra: endereço que não foi aberto/confirmado em fonte oficial não entra. Robô nenhum acrescenta endereço sozinho.
import type { Estilo } from './separar';

export type Area = 'fiscal' | 'dp' | 'contabil' | 'geral';
export type Norma = {
  id: string; titulo: string; curto: string; assunto: string; area: Area; link: string; estilo: Estilo;
  /** Como a pessoa chama a norma (sobre o texto sem acento, minúsculo, só letras e números). */
  ap: RegExp;
  /** Peso na busca: a lei principal vem antes da alteradora. */
  peso: number;
  /** Arquivo de partida (r2-gestao/docs/legislacao) e data em que o texto foi lido no site oficial. */
  partida?: { arquivo: string; lidoEm: string };
  /** false = a página oficial é um aplicativo sem texto no HTML: o robô não consegue ler; fica a partida e o aviso de idade. */
  robo: boolean;
  /** Mínimo de artigos para aceitar o que veio do site (página de erro ou cortada é recusada). */
  minimo: number;
  /** Página exportada do Word, com mais de 30 MB: baixa enxugando a formatação, até este tamanho. */
  pesada?: number;
  confirmadoEm: string;
};

const P = 'https://www.planalto.gov.br/ccivil_03/';
const G = 'https://appasp.economia.go.gov.br/legislacao/arquivos/';
const HOJE = '2026-12-24';
type Curta = [id: string, titulo: string, curto: string, assunto: string, area: Area, link: string, ap: RegExp, peso: number, minimo: number, partida?: string];
const FED: Curta[] = [
  ['lc123', 'LC 123/2006 (Simples Nacional e MEI)', 'LC 123/2006', 'simples nacional mei microempresa pequeno porte das opcao exclusao anexo sublimite', 'fiscal', 'leis/lcp/lcp123.htm', /\b(lc|lei complementar|lcp) ?(n |no )?123\b|\blei do simples\b|\bestatuto da micro/, 1.3, 90, 'LC_123_2006_Simples_Nacional_2026-12-19.txt'],
  ['lc214', 'LC 214/2025 (IBS, CBS e Imposto Seletivo)', 'LC 214/2025', 'reforma tributaria ibs cbs imposto seletivo split payment cashback cesta basica credito', 'fiscal', 'leis/lcp/lcp214compilado.htm', /\b(lc|lei complementar|lcp) ?(n |no )?214\b|\blei da reforma\b/, 1.25, 450, 'LC_214_2025_compilada.txt'],
  ['lc227', 'LC 227/2026 (Comitê Gestor do IBS, processo do IBS e ITCMD)', 'LC 227/2026', 'comite gestor ibs processo administrativo itcmd', 'fiscal', 'leis/lcp/lcp227.htm', /\b(lc|lei complementar|lcp) ?(n |no )?227\b/, 1, 100],
  ['ec132', 'EC 132/2023 (Reforma Tributária)', 'EC 132/2023', 'reforma tributaria transicao ibs cbs', 'fiscal', 'constituicao/Emendas/Emc/emc132.htm', /\b(ec|emenda constitucional|emenda) ?(n |no )?132\b/, 1, 10],
  ['dec12955', 'Decreto 12.955/2026 (Regulamento da CBS)', 'Decreto 12.955/2026', 'regulamento cbs apuracao credito documento fiscal', 'fiscal', '_ato2023-2026/2026/decreto/D12955.htm', /\b12955\b|\bregulamento da cbs\b/, 1.05, 200],
  ['lc87', 'LC 87/1996 (Lei Kandir, ICMS)', 'LC 87/1996', 'icms fato gerador base calculo credito', 'fiscal', 'leis/lcp/lcp87.htm', /\b(lc|lei complementar|lcp) ?(n |no )?87\b|\blei kandir\b|\bkandir\b/, 1.1, 25],
  ['lc116', 'LC 116/2003 (ISS)', 'LC 116/2003', 'iss imposto servicos lista de servicos local municipio retencao', 'fiscal', 'leis/lcp/lcp116.htm', /\b(lc|lei complementar|lcp) ?(n |no )?116\b|\blei do iss\b/, 1.15, 8],
  ['ctn', 'CTN (Lei 5.172/1966)', 'CTN', 'codigo tributario nacional prescricao decadencia lancamento responsabilidade certidao', 'fiscal', 'leis/l5172compilado.htm', /\bctn\b|\bcodigo tributario nacional\b|\b5172\b/, 1.15, 180],
  ['lei10637', 'Lei 10.637/2002 (PIS não cumulativo)', 'Lei 10.637/2002', 'pis pasep nao cumulativo credito', 'fiscal', 'leis/2002/l10637.htm', /\b10637\b/, 1.1, 40, 'Lei_10637_2002_PIS_nao_cumulativo_2026-12-19.txt'],
  ['lei10833', 'Lei 10.833/2003 (Cofins não cumulativa e retenções)', 'Lei 10.833/2003', 'cofins nao cumulativa credito retencao csll servicos', 'fiscal', 'leis/2003/l10.833.htm', /\b10833\b/, 1.1, 60, 'Lei_10833_2003_COFINS_nao_cumulativo_2026-12-19.txt'],
  ['lei10865', 'Lei 10.865/2004 (PIS/Cofins na importação e alíquotas)', 'Lei 10.865/2004', 'pis cofins importacao aliquota zero', 'fiscal', '_ato2004-2006/2004/lei/l10.865.htm', /\b10865\b/, 1, 30, 'Lei_10865_2004_importacao_aliquotas_2026-12-19.txt'],
  ['lei10925', 'Lei 10.925/2004 (PIS/Cofins alíquota zero de alimentos)', 'Lei 10.925/2004', 'pis cofins aliquota zero alimentos hortifruti agropecuario', 'fiscal', '_ato2004-2006/2004/lei/l10.925.htm', /\b10925\b/, 1.05, 12, 'Lei_10925_2004_aliquota_zero_alimentos_2026-12-19.txt'],
  ['lei10147', 'Lei 10.147/2000 (PIS/Cofins monofásico de medicamentos e higiene)', 'Lei 10.147/2000', 'pis cofins monofasico medicamentos perfumaria higiene farmacia', 'fiscal', 'leis/l10147.htm', /\b10147\b/, 1.05, 5, 'Lei_10147_2000_monofasico_higiene_medicamentos_2026-12-19.txt'],
  ['lei10485', 'Lei 10.485/2002 (PIS/Cofins monofásico de autopeças e veículos)', 'Lei 10.485/2002', 'pis cofins monofasico autopecas veiculos pneus', 'fiscal', 'leis/2002/l10485.htm', /\b10485\b/, 1.05, 5, 'Lei_10485_2002_autopecas_2026-12-19.txt'],
  ['lei13097', 'Lei 13.097/2015 (PIS/Cofins de bebidas frias)', 'Lei 13.097/2015', 'pis cofins monofasico bebidas frias cerveja refrigerante agua', 'fiscal', '_ato2015-2018/2015/lei/l13097.htm', /\b13097\b/, 1, 80, 'Lei_13097_2015_bebidas_frias_2026-12-19.txt'],
  ['lei9718', 'Lei 9.718/1998 (PIS/Cofins cumulativo e obrigatoriedade do Lucro Real)', 'Lei 9.718/1998', 'pis cofins cumulativo faturamento lucro real obrigadas lucro presumido opcao', 'fiscal', 'leis/l9718compilada.htm', /\b9718\b/, 1.1, 12, 'Lei_9718_1998_cumulativo_combustiveis_2026-12-19.txt'],
  ['rir', 'RIR/2018 (Decreto 9.580/2018)', 'RIR/2018', 'imposto de renda regulamento irpj irrf lucro real presumido despesas dedutiveis', 'fiscal', '_ato2015-2018/2018/decreto/D9580.htm', /\brir\b|\b9580\b|\bregulamento do imposto de renda\b/, 1, 800],
  ['lei9249', 'Lei 9.249/1995 (IRPJ e CSLL)', 'Lei 9.249/1995', 'irpj csll presuncao lucro presumido juros capital proprio dividendos', 'fiscal', 'leis/l9249.htm', /\b9249\b/, 1.15, 20],
  ['lei9430', 'Lei 9.430/1996 (apuração, multas e compensação federais)', 'Lei 9.430/1996', 'irpj trimestral multa de oficio multa de mora compensacao perdcomp', 'fiscal', 'leis/l9430.htm', /\b9430\b/, 1.15, 60],
  ['lei12973', 'Lei 12.973/2014 (IRPJ, CSLL e contabilidade)', 'Lei 12.973/2014', 'irpj csll receita bruta ajuste lucro real', 'fiscal', '_ato2011-2014/2014/lei/l12973.htm', /\b12973\b/, 1, 80],
  ['lei9250', 'Lei 9.250/1995 (IR da pessoa física e alta renda)', 'Lei 9.250/1995', 'imposto de renda pessoa fisica dividendos altas rendas tributacao minima reducao', 'fiscal', 'leis/l9250.htm', /\b9250\b/, 1.05, 25],
  ['lei7713', 'Lei 7.713/1988 (IR da pessoa física)', 'Lei 7.713/1988', 'imposto de renda pessoa fisica isencao molestia grave', 'fiscal', 'leis/l7713compilada.htm', /\b7713\b/, 0.95, 30],
  ['lei15270', 'Lei 15.270/2025 (redução do IR e dividendos)', 'Lei 15.270/2025', 'reducao imposto renda 5000 7350 dividendos altas rendas', 'fiscal', '_ato2023-2026/2025/lei/L15270.htm', /\b15270\b/, 1, 4],
  ['lc224', 'LC 224/2025 (redução de benefícios fiscais)', 'LC 224/2025', 'reducao beneficios incentivos tributarios lucro presumido 5 milhoes acrescimo', 'fiscal', 'leis/lcp/lcp224.htm', /\b(lc|lei complementar|lcp) ?(n |no )?224\b/, 1.05, 8],
  ['lc236', 'LC 236/2026 (multas e processo no CTN)', 'LC 236/2026', 'multa teto processo administrativo transacao mediacao', 'fiscal', 'leis/lcp/lcp236.htm', /\b(lc|lei complementar|lcp) ?(n |no )?236\b/, 1, 2],
  ['lc238', 'LC 238/2026 (novo limite do MEI)', 'LC 238/2026', 'mei limite 110 mil 140 mil remissao empregado', 'fiscal', 'leis/lcp/lcp238.htm', /\b(lc|lei complementar|lcp) ?(n |no )?238\b/, 1.1, 8],
  ['lc239', 'LC 239/2026 (gestão fiscal; altera a LC 224/2025)', 'LC 239/2026', 'beneficios fiscais limitacao', 'fiscal', 'leis/lcp/lcp239.htm', /\b(lc|lei complementar|lcp) ?(n |no )?239\b/, 0.9, 10],
  ['lc242', 'LC 242/2026 (altera a LC 214/2025)', 'LC 242/2026', 'ibs cbs transporte aereo residuos solidos parcerias sus', 'fiscal', 'leis/lcp/lcp242.htm', /\b(lc|lei complementar|lcp) ?(n |no )?242\b/, 0.95, 5],
  ['clt', 'CLT (Decreto-Lei 5.452/1943)', 'CLT', 'trabalho empregado jornada ferias rescisao aviso previo contrato salario', 'dp', 'decreto-lei/del5452compilado.htm', /\bclt\b|\bconsolidacao das leis do trabalho\b|\b5452\b/, 1.25, 600],
  ['lei605', 'Lei 605/1949 (repouso semanal e feriados)', 'Lei 605/1949', 'repouso semanal remunerado feriado dsr', 'dp', 'leis/l0605.htm', /\b(lei|l) ?(n |no )?605\b/, 1.15, 8],
  ['lei4090', 'Lei 4.090/1962 (13º salário)', 'Lei 4.090/1962', 'gratificacao natal decimo terceiro', 'dp', 'leis/l4090.htm', /\b4090\b/, 1.15, 3],
  ['lei4749', 'Lei 4.749/1965 (pagamento do 13º)', 'Lei 4.749/1965', 'gratificacao natal decimo terceiro prazo parcela adiantamento', 'dp', 'leis/l4749.htm', /\b4749\b/, 1.15, 6],
  ['lei8036', 'Lei 8.036/1990 (FGTS)', 'Lei 8.036/1990', 'fgts deposito multa saque rescisao', 'dp', 'leis/l8036consol.htm', /\b8036\b|\blei do fgts\b/, 1.2, 28],
  ['lei6019', 'Lei 6.019/1974 (trabalho temporário e terceirização)', 'Lei 6.019/1974', 'trabalho temporario terceirizacao prestacao de servicos', 'dp', 'leis/l6019.htm', /\b6019\b/, 1.1, 15],
  ['lei14457', 'Lei 14.457/2022 (Emprega + Mulheres e CIPA)', 'Lei 14.457/2022', 'reembolso creche assedio cipa mulheres', 'dp', '_ato2019-2022/2022/lei/L14457.htm', /\b14457\b|\bemprega mais mulheres\b/, 1.05, 20],
  ['lei14611', 'Lei 14.611/2023 (igualdade salarial)', 'Lei 14.611/2023', 'igualdade salarial mulheres homens relatorio transparencia', 'dp', '_ato2023-2026/2023/lei/l14611.htm', /\b14611\b/, 1.1, 5],
  ['lc150', 'LC 150/2015 (trabalho doméstico)', 'LC 150/2015', 'empregado domestico simples domestico dae', 'dp', 'leis/lcp/lcp150.htm', /\b(lc|lei complementar|lcp) ?(n |no )?150\b/, 1.1, 35],
  ['dec10854', 'Decreto 10.854/2021 (regulamento trabalhista: VT, PAT, 13º)', 'Decreto 10.854/2021', 'vale transporte pat alimentacao gratificacao natal registro ponto', 'dp', '_ato2019-2022/2021/decreto/D10854.htm', /\b10854\b/, 1.1, 120],
  ['dec3048', 'Decreto 3.048/1999 (Regulamento da Previdência)', 'Decreto 3.048/1999', 'previdencia inss contribuicao beneficio rat retencao salario de contribuicao', 'dp', 'decreto/d3048compilado.htm', /\b3048\b|\bregulamento da previdencia\b/, 1, 300],
  ['lei8212', 'Lei 8.212/1991 (custeio do INSS)', 'Lei 8.212/1991', 'inss contribuicao patronal empresa segurado salario de contribuicao retencao', 'dp', 'leis/l8212cons.htm', /\b8212\b/, 1.15, 80],
  ['lei8213', 'Lei 8.213/1991 (benefícios do INSS)', 'Lei 8.213/1991', 'inss auxilio doenca maternidade acidente estabilidade cota pcd', 'dp', 'leis/l8213cons.htm', /\b8213\b/, 1.15, 120],
  ['lei12506', 'Lei 12.506/2011 (aviso prévio proporcional)', 'Lei 12.506/2011', 'aviso previo proporcional 90 dias', 'dp', '_ato2011-2014/2011/lei/l12506.htm', /\b12506\b/, 1.15, 2],
  ['lei7998', 'Lei 7.998/1990 (seguro-desemprego e abono)', 'Lei 7.998/1990', 'seguro desemprego abono salarial fat', 'dp', 'leis/l7998.htm', /\b7998\b/, 1.15, 20],
  ['lei10820', 'Lei 10.820/2003 (consignado em folha)', 'Lei 10.820/2003', 'desconto folha emprestimo consignado', 'dp', 'leis/2003/l10.820.htm', /\b10820\b/, 1.1, 6],
  ['lei10101', 'Lei 10.101/2000 (PLR)', 'Lei 10.101/2000', 'participacao lucros resultados plr', 'dp', 'leis/l10101.htm', /\b10101\b/, 1.15, 5],
  ['lei7418', 'Lei 7.418/1985 (vale-transporte)', 'Lei 7.418/1985', 'vale transporte 6%', 'dp', 'leis/l7418.htm', /\b7418\b/, 1.15, 5],
  ['lei11788', 'Lei 11.788/2008 (estágio)', 'Lei 11.788/2008', 'estagio estagiario bolsa recesso', 'dp', '_ato2007-2010/2008/lei/l11788.htm', /\b11788\b|\blei do estagio\b/, 1.15, 15],
  ['lei15371', 'Lei 15.371/2026 (licença-paternidade)', 'Lei 15.371/2026', 'licenca paternidade salario paternidade pai', 'dp', '_ato2023-2026/2026/lei/L15371.htm', /\b15371\b/, 1.15, 10],
  ['ec141', 'EC 141/2026 (jornada de 40 horas e fim da 6x1)', 'EC 141/2026', 'jornada 40 horas 42 horas 6x1 descanso', 'dp', 'constituicao/Emendas/Emc/emc141.htm', /\b(ec|emenda constitucional|emenda) ?(n |no )?141\b/, 1.15, 6],
  ['lei6404', 'Lei 6.404/1976 (Lei das S.A.)', 'Lei 6.404/1976', 'sociedade acoes demonstracoes financeiras balanco reserva dividendo', 'contabil', 'leis/l6404consol.htm', /\b6404\b|\blei das (s a|sa)\b/, 1.1, 250],
  ['cc', 'Código Civil (Lei 10.406/2002)', 'Código Civil', 'sociedade limitada empresario livros escrituracao contrato social', 'contabil', 'leis/2002/l10406compilada.htm', /\bcodigo civil\b|\b10406\b/, 0.95, 1700],
  ['lgpd', 'LGPD (Lei 13.709/2018)', 'LGPD', 'dados pessoais titular controlador encarregado incidente', 'geral', '_ato2015-2018/2018/lei/l13709.htm', /\blgpd\b|\b13709\b/, 1.1, 60],
  ['cf', 'Constituição Federal', 'CF/1988', 'constituicao direitos trabalhadores sistema tributario', 'geral', 'constituicao/constituicaocompilado.htm', /\b(cf|constituicao)\b/, 0.95, 240],
];
const RFB = (id: string) => `https://normasinternet2.receita.fazenda.gov.br/#/consulta/externa/${id}`;
const cgsn = (n: string, ano: string, assunto: string, ato: string, arquivo: string, peso: number): Norma => ({ id: `cgsn${n}`, titulo: `Resolução CGSN ${n}/${ano}`, curto: `Resolução CGSN ${n}/${ano}`, assunto, area: 'fiscal', link: RFB(ato), estilo: n === '140' ? 'cgsn' : 'texto', ap: new RegExp(`\\b(cgsn|resolucao) ?(cgsn )?(n |no )?${n}\\b`), peso, partida: { arquivo: `FEDERAL/${arquivo}`, lidoEm: '2026-12-19' }, robo: false, minimo: 1, confirmadoEm: HOJE });
const go = (id: string, titulo: string, curto: string, assunto: string, caminho: string, ap: RegExp, peso: number, minimo: number, arquivo = ''): Norma => ({ id, titulo, curto, assunto, area: 'fiscal', link: G + caminho, estilo: 'go', ap, peso, minimo, partida: { arquivo: `GO_LTE/${arquivo || caminho.replace(/\.htm$/, '.txt')}`, lidoEm: '2026-12-15' }, robo: true, confirmadoEm: HOJE });

export const NORMAS: Norma[] = [
  ...FED.map(([id, titulo, curto, assunto, area, link, ap, peso, minimo, partida]): Norma => ({ id, titulo, curto, assunto, area, link: P + link, estilo: 'planalto', ap, peso, minimo, robo: true, confirmadoEm: HOJE, ...(partida ? { partida: { arquivo: `FEDERAL/${partida}`, lidoEm: '2026-12-19' } } : {}) })),
  cgsn('140', '2018', 'simples nacional regulamento pgdas mei exclusao opcao defis parcelamento', '92278', 'Resolucao_CGSN_140_2018_multivigente_Receita_2026-12-19.txt', 1.25),
  cgsn('190', '2026', 'simples nacional ibs cbs reforma opcao regime regular', '152832', 'Resolucao_CGSN_190_2026_Receita_2026-12-19.txt', 1.05),
  cgsn('195', '2026', 'simples nacional', '154194', 'Resolucao_CGSN_195_2026_Receita_2026-12-19.txt', 1),
  cgsn('196', '2026', 'simples nacional defis regime de caixa', '154694', 'Resolucao_CGSN_196_2026_Receita_2026-12-19.txt', 1.05),
  cgsn('198', '2026', 'mei limite 110 mil empregados desenquadramento', '154765', 'Resolucao_CGSN_198_2026_Receita_2026-12-19.txt', 1.1),
  { id: 'conv142', titulo: 'Convênio ICMS 142/2018 (regras da substituição tributária e CEST)', curto: 'Convênio ICMS 142/2018', assunto: 'icms substituicao tributaria cest mva', area: 'fiscal', link: 'https://www.confaz.fazenda.gov.br/legislacao/convenios/2018/CV142_18', estilo: 'texto', ap: /\b(convenio|cv|conv) ?(icms )?(n |no )?142\b/, peso: 1, minimo: 30, robo: true, confirmadoEm: HOJE, partida: { arquivo: 'FEDERAL/Convenio_ICMS_142_2018_site_CONFAZ_2026-12-19.txt', lidoEm: '2026-12-19' } },
  go('cte', 'CTE-GO (Lei 11.651/1991, Código Tributário de Goiás)', 'CTE-GO', 'goias icms itcd ipva aliquota multa fato gerador', 'cte/CTE.htm', /\bcte go\b|\bcte\b|\b11651\b|\bcodigo tributario (do estado|estadual|de goias)\b/, 1.3, 150),
  go('rcte', 'RCTE-GO (Decreto 4.852/1997, Regulamento do ICMS de Goiás)', 'RCTE-GO', 'goias icms regulamento credito documento fiscal aliquota base calculo', 'Rcte/RCTE.htm', /\brcte\b|\b4852\b|\bregulamento do icms\b/, 1.3, 300),
  go('rcte8', 'RCTE-GO, Anexo VIII (Substituição Tributária)', 'RCTE-GO, Anexo VIII', 'goias icms substituicao tributaria st mercadorias mva iva', 'Rcte/Anexos/ANEXO_08_Substituicao_Tributaria.htm', /\banexo (8|viii)\b/, 1.2, 30),
  go('rcte9', 'RCTE-GO, Anexo IX (Benefícios Fiscais)', 'RCTE-GO, Anexo IX', 'goias icms beneficio fiscal isencao reducao base credito outorgado protege', 'Rcte/Anexos/ANEXO_09_Beneficio_Fiscal.htm', /\banexo (9|ix)\b/, 1.2, 15),
  go('rcte12', 'RCTE-GO, Anexo XII (Obrigações e operações específicas)', 'RCTE-GO, Anexo XII', 'goias icms operacoes especificas', 'Rcte/Anexos/ANEXO_12_Operacoes_Especiais.htm', /\banexo (12|xii)\b/, 1.1, 20),
  go('rcte13', 'RCTE-GO, Anexo XIII (Procedimentos especiais)', 'RCTE-GO, Anexo XIII', 'goias icms procedimentos especiais', 'Rcte/Anexos/ANEXO_13_Atividades_Especiais.htm', /\banexo (13|xiii)\b/, 1.05, 10),
  go('rcte15', 'RCTE-GO, Anexo XV (venda a consumidor final não contribuinte em Goiás)', 'RCTE-GO, Anexo XV', 'goias icms difal consumidor final nao contribuinte', 'Rcte/Anexos/ANEXO_15_DAS_OPERACOES_E_PRESTACOES_QUE_DESTINEM_MERCADORIA_BEM_OU_SERVICO_A_CONSUMIDOR_FINAL_NAO_CONTRIBUINTE_LOCALIZADO_NO_ESTADO_DE_GOIAS.htm', /\banexo (15|xv)\b/, 1.1, 5),
  go('rcte20', 'RCTE-GO, Anexo XX (DIFAL do Simples Nacional)', 'RCTE-GO, Anexo XX', 'goias icms difal simples nacional apuracao pagamento', 'Rcte/Anexos/ANEXO_20_DA_APURACAO_E_DO_PAGAMENTO_DO_ICMS_DIFAL_SN.htm', /\banexo (20|xx)\b/, 1.2, 3),
];
for (const n of NORMAS) if (n.id === 'rcte8' || n.id === 'rcte9') n.pesada = 200 * 1024 * 1024; // "página grande demais" no servidor em 25/12/2026
  else if (n.id === 'conv142') n.pesada = 60 * 1024 * 1024; // CONFAZ lento: passou de 90 s três vezes em 25/12/2026; no modo pesado a espera é de 5 minutos
export const NORMA_POR_ID = new Map(NORMAS.map((n) => [n.id, n]));

/** Normas citadas pelo nome/apelido na pergunta (texto já normalizado). */
export const normasCitadas = (normalizada: string): Norma[] => NORMAS.filter((n) => n.ap.test(normalizada));

/** Domínios que o servidor pode abrir. Nada fora daqui é baixado, nem por redirecionamento. */
export const DOMINIOS_PERMITIDOS = ['www.planalto.gov.br', 'planalto.gov.br', 'www.gov.br', 'www.confaz.fazenda.gov.br', 'appasp.economia.go.gov.br', 'goias.gov.br', 'www8.receita.fazenda.gov.br', 'www.cgibs.gov.br', 'cgibs.gov.br', 'portaldalegislacao.presidencia.gov.br'] as const;
export function podeAbrir(url: string): boolean {
  try { const u = new URL(url); return u.protocol === 'https:' && !u.username && !u.password && !u.port && (DOMINIOS_PERMITIDOS as readonly string[]).includes(u.hostname.toLowerCase()); } catch { return false; }
}
