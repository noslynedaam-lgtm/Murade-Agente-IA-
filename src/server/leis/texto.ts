// Base de leis: palavras da busca. O índice e a pergunta usam ESTAS mesmas regras (radical simples do português + sinônimos do dia a dia).

export const semAcento = (s: string) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const PARADAS = new Set((
  'a o e as os um uma uns umas de do da dos das em no na nos nas ao aos para por pelo pela pelos pelas com sem que se seu sua seus suas ou como mais menos muito este esta esse essa isto isso aquele aquela ser foi sao estao ha ter tem tenho '
  + 'nao sim ja quando qual quais quem onde sobre entre ate tambem so diz dizem fala falam posso pode podem devo deve devem preciso precisa quero saber me eu ele ela voce vex favor explica explique mostra mostre '
  + 'caput inciso alinea paragrafo art artigo artigos lei leis lc nº numero tipo coisa gente pra pro ta to ne ai la aqui vai vou fica ficar faz fazer feito tal cada seja sera sido lhe lhes nele nela dele dela deste desta desse dessa neste nesta cujo cuja'
).split(' '));

/** Radical curto: junta singular/plural, masculino/feminino e as terminações verbais mais comuns. Igual no índice e na pergunta. */
export function raiz(p: string): string {
  if (/\d/.test(p) || p.length < 4) return p;
  let r = p;
  if (/(coes|soes|aes|oes)$/.test(r)) r = r.replace(/(oes|aes)$/, 'ao');
  else if (/[aeou]is$/.test(r) && r.length > 4) r = `${r.slice(0, -2)}l`;
  else if (r.endsWith('ns')) r = `${r.slice(0, -2)}m`;
  else if (/(r|z|s)es$/.test(r) && r.length > 5) r = r.slice(0, -2);
  else if (r.endsWith('s') && !r.endsWith('ss')) r = r.slice(0, -1);
  if (r.length > 5) {
    const m = /^(.{4,}?)(amento|imento|acao|icao|adora|ador|edor|idor|ariamente|mente|ando|endo|indo|aram|eram|iram|arem|erem|irem|ado|ada|ido|ida|ou|eu|iu|ei|ar|er|ir|ario|aria|orio|oria|avel|ivel|ante|ente)$/.exec(r);
    if (m) r = m[1];
  }
  if (r.length > 4) r = r.replace(/[aeo]$/, '');
  return r;
}

/** Palavras com o radical, sem repetição de limpeza: 11.651 vira 11651; "s-1200" vira s1200; "13º" vira 13. */
export function palavras(texto: string): string[] {
  const t = semAcento(texto).toLowerCase()
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1')
    .replace(/\b([srd])-(\d{4})\b/g, '$1$2')
    .replace(/\b(pgdas|dasn|nfc?|nfs|cte|e)-(d|e|simei|social)\b/g, '$1$2')
    .replace(/(\d)[ºo°ª](?![a-z])/g, '$1');
  const out: string[] = [];
  for (const p of t.match(/[a-z0-9]+/g) ?? []) if (p.length > 1 && p.length < 26 && !PARADAS.has(p)) out.push(raiz(p));
  return out;
}

// Como o povo fala → como a lei escreve. Expressões primeiro (viram palavras a mais na busca, com peso menor).
const SINONIMOS: [RegExp, string][] = [
  [/\b(holerite|contra ?cheque|contracheque)s?\b/, 'recibo pagamento salario comprovante'],
  [/\b(encargos?)\b/, 'contribuicao previdenciaria patronal fgts'],
  [/\b(st|icms st|icmsst)\b/, 'substituicao tributaria'],
  [/\bdifal\b/, 'diferencial aliquotas interestadual'],
  [/\bpro ?-?labore\b/, 'remuneracao contribuinte individual socio administrador'],
  [/\b(mandar|mandei|mandou|mandando|botar|por) (ele |ela |o cara )?(embora|na rua|pra rua)\b|\b(demiti|demitir|demissao|dispensar|dispensei|desligar|desligamento)\b/, 'dispensa rescisao contrato'],
  [/\b(pediu|pedir|pede) (as )?(contas?|demissao)\b/, 'pedido demissao empregado rescisao'],
  [/\b(acerto|verbas rescisorias)\b/, 'rescisao verbas rescisorias pagamento prazo'],
  [/\b(13|decimo terceiro|13 salario|abono de natal)\b/, 'gratificacao natalina decimo terceiro'],
  [/\b(folga|dsr|rsr|domingo)\b/, 'repouso semanal remunerado'],
  [/\b(feriados?)\b/, 'feriado repouso remunerado dobro'],
  [/\b(hora extra|horas extras|he)\b/, 'horas suplementares remuneracao hora normal duracao trabalho'],
  [/\b(banco de horas)\b/, 'compensacao horas acordo'],
  [/\b(almoco|intervalo|hora do almoco)\b/, 'intervalo repouso alimentacao'],
  [/\b(gravida|gestante|gravidez)\b/, 'gestante maternidade estabilidade'],
  [/\b(pai|paternidade)\b/, 'licenca paternidade'],
  [/\b(vender ferias|vender 10 dias|vender dez dias|abono de ferias)\b/, 'abono pecuniario ferias converter terco'],
  [/\b(vt|vale transporte|passagem)\b/, 'vale transporte deslocamento'],
  [/\b(vr|va|vale alimentacao|vale refeicao|ticket|pat)\b/, 'alimentacao trabalhador auxilio'],
  [/\b(registrar|assinar) (a )?(carteira|ctps)|\bcarteira assinada\b/, 'anotacao carteira trabalho registro empregado'],
  [/\b(empregada domestica|domestica|faxineira|baba)\b/, 'empregado domestico'],
  [/\b(consignado|emprestimo)\b/, 'desconto folha prestacoes emprestimo consignado'],
  [/\b(periculosidade)\b/, 'atividades perigosas adicional'],
  [/\b(insalubridade)\b/, 'atividades insalubres adicional'],
  [/\b(experiencia)\b/, 'contrato experiencia prazo'],
  [/\b(atestado|afastad[oa]|encostad[oa])\b/, 'afastamento doenca auxilio incapacidade'],
  [/\b(nota fria|sonegar|sonegacao|caixa 2|caixa dois)\b/, 'fraude sonegacao crime omissao receita'],
  [/\b(parcelar|parcelamento)\b/, 'parcelamento debitos parcelas'],
  [/\b(imposto pago a mais|pagar a mais|paguei a mais|paguei duas vezes|em dobro)\b/, 'restituicao indebito compensacao pagamento indevido'],
  [/\b(prescreve|caduca|prescricao|decadencia|quantos anos)\b/, 'prescricao decadencia prazo extingue cinco anos'],
  [/\b(guardar|guarda|arquivar)\b/, 'conservar documentos prazo livros'],
  [/\b(monofasic[oa]s?)\b/, 'monofasica incidencia aliquota zero revenda'],
  [/\b(lucros? (diferente|desproporcional|desigual)|(diferente|desproporcional)\w* (da|do|das|a) (participacao|cotas?|quotas?|capital))\b/, 'lucros perdas proporcao quotas estipulacao contrato socio participa desproporcional'],
  [/\b(sociedade anonima|s ?a)\b.*\bdemonstrac|\bdemonstrac\w+.*\b(sociedade anonima|s ?a)\b/, 'companhia demonstracoes financeiras balanco patrimonial exercicio social'],
  [/\b(passei|passou|estourei|estourou|ultrapassei|ultrapassou) (de|do|o|dos)\b.*\bsimples\b/, 'exceder limite receita bruta exclusao excluida empresa pequeno porte'],
  [/\b(herdeir[oa]s?|heranca)\b/, 'itcd causa mortis transmissao aliquota base calculo'],
  [/\b(compensar|compensacao)\b/, 'compensacao creditos restituicao ressarcimento declaracao debitos proprios'],
  [/\b(irpj|lucro real|lucro presumido)\b.*\b(vence|vencimento|pagar|prazo)\b/, 'imposto devido pago quota unica ultimo dia util mes subsequente encerramento periodo apuracao trimestral'],
  [/\b(sozinh[oa]|um (so )?socio|unipessoal)\b/, 'sociedade limitada constituida uma pessoa socio unico quotas'],
  [/\b(cesta basica)\b/, 'cesta basica alimentos aliquota zero reducao'],
  [/\b(ibs|cbs|reforma)\b/, 'ibs cbs'],
  [/\b(cashback)\b/, 'devolucoes personalizadas familias baixa renda'],
  [/\b(split payment|split)\b/, 'recolhimento liquidacao financeira'],
  [/\b(imposto do pecado|seletivo)\b/, 'imposto seletivo prejudiciais saude'],
  [/\b(dividendos?|distribuicao de lucros?|tirar lucro|retirar lucro)\b/, 'lucros dividendos distribuidos'],
  [/\b(jcp)\b/, 'juros capital proprio'],
  [/\b(fator r|fatorr)\b/, 'folha salarios receita bruta anexo'],
  [/\b(estourei|estourou|passei|ultrapassei|ultrapassou|excedi) (d?o )?(limite|teto|faturamento)\b/, 'excesso receita bruta limite exclusao desenquadramento'],
  [/\b(sair do simples|excluid[oa] do simples)\b/, 'exclusao simples nacional'],
  [/\b(desenquadrar|desenquadramento)\b/, 'desenquadramento mei'],
  [/\b(produtor rural|fazenda|roca)\b/, 'produtor rural'],
  [/\b(credito outorgado|outorgado)\b/, 'credito outorgado'],
  [/\b(frete)\b/, 'transporte frete'],
  [/\b(lgpd|dados pessoais|vazamento|vazou)\b/, 'dados pessoais tratamento titular'],
  [/\b(sociedade anonima|s a|sa)\b/, 'companhia acoes'],
  [/\b(desproporcional|diferente da participacao|mais para um socio)\b/, 'socio participa lucros perdas proporcao quotas estipulacao contrario'],
  [/\b(balanco|dre|demonstracoes contabeis)\b/, 'demonstracoes financeiras balanco patrimonial'],
  [/\b(abrir empresa|abertura de empresa)\b/, 'inscricao empresario registro publico empresas mercantis'],
  [/\b(sem nota|nao emitir nota|nao deu nota|nao emitiu nota|sem emitir nota|nao emitir)\b/, 'multas aplicaveis saida mercadoria desacompanhada documentacao fiscal documento falta emissao'],
  [/\baliquotas?\b.*\b(icms|goias)\b|\bicms\b.*\baliquotas?\b/, 'aliquotas imposto operacoes internas interestaduais'],
  [/\b(shampoo|xampu|condicionador|perfume|cosmetico|desodorante|sabonete|farmacia|remedio|medicamento)s?\b/, 'produtos higiene pessoal perfumaria medicamentos receita bruta venda aliquotas'],
  [/\b(cerveja|refrigerante|bebida)s?\b/, 'bebidas aguas refrigerantes cervejas'],
  [/\b(autopecas?|pneus?|peca de carro|pecas de carro)\b/, 'autopecas veiculos'],
  [/\b(nota errada|cancelar nota|cancelamento de nota)\b/, 'cancelamento nota fiscal eletronica prazo'],
  [/\b(uso e consumo|material de consumo)\b/, 'uso consumo estabelecimento credito'],
  [/\b(imobilizado|maquina|ciap)\b/, 'ativo imobilizado permanente credito quarenta oito avos'],
  [/\b(filial|filiais|matriz)\b/, 'estabelecimentos mesmo titular transferencia'],
  [/\b(socio|quotas|cotas) (saiu|sair|vendeu|sai)\b|\bex socio\b|\bsair da sociedade\b/, 'cessao quotas retirada responsabilidade dois anos'],
  [/\b(quem ganha|isento|isencao) .*(ir|imposto de renda)\b/, 'reducao imposto rendimentos tributaveis mensal'],
  [/\b(madrugada)\b/, 'trabalho noturno adicional hora noturna'],
  [/\b(bebe|teve filho|teve nenem|ganhou nenem|parto|nascimento)\b/, 'licenca maternidade gestante cento vinte dias'],
  [/\b(herdeiros?|heranca|inventario|doacao|falecid[oa])\b/, 'itcd transmissao causa mortis sucessao doacao'],
  [/\b(ltda|limitada|dono sozinho|um socio so|unipessoal)\b/, 'sociedade limitada responsabilidade socios quotas'],
  [/\b(passei de|passou de|ultrapass\w+|estour\w+)\b/, 'excesso limite receita bruta exclusao'],
  [/\b(noturno|noite)\b/, 'trabalho noturno hora'],
  [/\b(cartao de ponto|bater ponto|livro de ponto|ponto eletronico)\b/, 'registro hora entrada saida trabalhadores'],
  [/\b(home office|teletrabalho)\b/, 'teletrabalho trabalho remoto'],
  [/\b(deficiente|pcd|cota)\b/, 'pessoas deficiencia reabilitados cargos'],
  [/\b(acidente)\b/, 'acidente trabalho auxilio'],
  [/\b(atraso|atrasad[oa]|vencid[oa]|fora do prazo)\b/, 'multa mora atraso juros'],
  [/\b(6x1|seis por um|escala)\b/, 'jornada quarenta horas semanais repouso'],
  [/\b(estagiario|estagio)\b/, 'estagio estagiario'],
  [/\b(menor|jovem) aprendiz\b/, 'aprendizagem aprendiz'],
  [/\b(terceirizado|terceirizacao|terceirizar)\b/, 'prestacao servicos terceiros empresa tomadora contratante'],
  [/\b(temporario)\b/, 'trabalho temporario'],
  [/\b(assedio)\b/, 'assedio sexual violencia cipa'],
  [/\b(igualdade salarial|mesmo salario|equiparacao)\b/, 'igualdade salarial criterios remuneratorios'],
  [/\b(plr|participacao nos lucros)\b/, 'participacao lucros resultados'],
  [/\b(seguro desemprego)\b/, 'seguro desemprego parcelas'],
  [/\b(cprb|desoneracao)\b/, 'desoneracao folha contribuicao receita bruta'],
];
const SO_FALA = new Set(['ainda', 'saindo', 'consegue', 'tirar', 'usar', 'entra', 'menor', 'maior', 'mudou', 'agora', 'coisa', 'certo', 'goias', 'goiania', 'estado', 'quanto', 'quantos', 'quantas', 'pago', 'paga', 'pagar', 'funcionario', 'funcionaria', 'funcionarios', 'empresa', 'cliente', 'hoje', 'agora', 'dia', 'dias', 'mes', 'ano'].map(raiz));
const TROCAS: Record<string, string> = { funcionario: 'empregado', funcionaria: 'empregado', funcionarios: 'empregado', colaborador: 'empregado', colaboradores: 'empregado', patrao: 'empregador', faturamento: 'receita', faturar: 'receita', faturo: 'receita', imposto: 'imposto', mercadoria: 'mercadoria', porcentagem: 'aliquota', percentual: 'percentual', taxa: 'aliquota', recolher: 'recolhimento', multa: 'multa' };

const compactar = (t: string) => ` ${semAcento(t).toLowerCase().replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1').replace(/(\d)[ºo°ª](?![a-z])/g, '$1').replace(/[^a-z0-9%]+/g, ' ').trim()} `;
export const normalizarPergunta = compactar;

export type PalavraPesada = { p: string; peso: number };
/** Palavras da pergunta (peso 1), das trocas simples (0,8) e dos sinônimos (0,45). Palavras de conversa valem menos. */
export function palavrasDaPergunta(pergunta: string): PalavraPesada[] {
  const mapa = new Map<string, number>();
  const por = (p: string, peso: number) => { if ((mapa.get(p) ?? 0) < peso) mapa.set(p, peso); };
  const n = compactar(pergunta);
  const pct = new Set([...n.matchAll(/ (\d+)%/g)].map((m) => m[1]));
  for (const p of palavras(pergunta)) por(p, SO_FALA.has(p) || pct.has(p) ? 0.35 : 1);
  for (const [de, para] of Object.entries(TROCAS)) if (n.includes(` ${de} `)) for (const p of palavras(para)) por(p, 0.8);
  for (const [re, para] of SINONIMOS) if (re.test(n)) for (const p of palavras(para)) por(p, 0.45);
  return [...mapa].map(([p, peso]) => ({ p, peso })).slice(0, 40);
}

/** "Art. 18-A" → "18-a"; "1.234" → "1234". */
export const numeroArtigo = (s: string) => semAcento(s).toLowerCase().replace(/^(art(igo)?s?|clausula|cl)\.?\s*/, '').replace(/[.\sº°]/g, '').replace(/^(\d+)o(?=$|-)/, '$1');

/** Artigos citados na pergunta: "art 477", "artigos 59 e 60", "art. 18-A". */
export function artigosCitados(pergunta: string): string[] {
  const t = semAcento(pergunta).toLowerCase().replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1').replace(/(\d)[ºo°](?![a-z])/g, '$1');
  const out = new Set<string>();
  for (const m of t.matchAll(/\b(?:art|arts|artigo|artigos)\.?\s*(\d+(?:\s*-\s*[a-z]{1,2}\b)?)((?:\s*(?:,|e|a)\s*(?:art\.?\s*)?\d+(?:-[a-z]{1,2}\b)?)*)/g)) {
    out.add(m[1].replace(/\s/g, ''));
    for (const x of m[2].matchAll(/\d+(?:-[a-z]{1,2}\b)?/g)) out.add(x[0]);
  }
  return [...out].slice(0, 6);
}
