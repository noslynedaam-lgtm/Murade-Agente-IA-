// Entender a pergunta: é de lei? é continuação da conversa? falta um dado que muda a resposta? Tudo por regra, sem gastar IA.
import { pareceSeguimento, termos } from '../consultor/similaridade';
import { normalizarPergunta } from './texto';

export type Fala = { role: 'user' | 'assistant'; content: string };

/** Histórico que veio da tela: valida, corta e mantém as últimas falas (o servidor nunca confia no tamanho). */
export function limparHistorico(h: unknown, max = 8, porFala = 1500, total = 9000): Fala[] {
  if (!Array.isArray(h)) return [];
  const boas = h.filter((x) => x && typeof x === 'object' && (x.role === 'user' || x.role === 'assistant') && typeof x.content === 'string' && x.content.trim())
    .slice(-max).map((x): Fala => ({ role: x.role, content: x.content.trim().slice(0, porFala) }));
  let soma = 0; const out: Fala[] = [];
  for (let i = boas.length - 1; i >= 0; i--) { soma += boas[i].content.length; if (soma > total) break; out.unshift(boas[i]); }
  while (out.length && out[0].role === 'assistant') out.shift(); // conversa começa pela pessoa
  return out;
}

const DE_LEI = /\b(lei|leis|lc|decreto|resolucao|instrucao normativa|artigo|art|norma|normas|clt|ctn|cf|constituicao|rcte|cte|rir|convenio|portaria|imposto|impostos|tributo|tributos|tributacao|icms|iss|issqn|ipi|pis|cofins|irpj|csll|irrf|ir|ipva|itcd|iptu|ibs|cbs|cest|ncm|cfop|cst|csosn|difal|st|substituicao tributaria|monofasic[oa]|aliquota|aliquotas|simples|mei|simei|lucro presumido|lucro real|presumido|cgsn|pgdas\w*|das|defis|dasn\w*|dctfweb|reinf|esocial|sped|efd|ecd|ecf|dirbi|perdcomp|compensar|compensacao|restituicao|credito outorgado|beneficio fiscal|protege|nota fiscal|notas fiscais|nfe|nfse|nfce|reforma|split|cashback|imposto seletivo|retencao|reter|retido|encargo|encargos|fgts|inss|previdencia|patronal|rat|fap|pro labore|prolabore|dividendos|distribuicao de lucros?|parcelamento|parcelar|divida ativa|certidao|cnd|prescreve|prescricao|decadencia|ferias|13|decimo terceiro|rescisao|acerto|aviso previo|demitir|demissao|dispensa|justa causa|mandar embora|hora extra|horas extras|banco de horas|jornada|escala|6x1|12x36|intervalo|almoco|adicional|insalubridade|periculosidade|noturno|folga|feriado|dsr|vale transporte|vale alimentacao|holerite|contracheque|salario|salario minimo|piso|carteira|registrar|registro|contrato de experiencia|experiencia|estagio|estagiario|aprendiz|temporario|terceirizad[oa]|domestica|diarista|gestante|gravida|licenca|maternidade|paternidade|atestado|afastad[oa]|afastamento|auxilio doenca|acidente de trabalho|seguro desemprego|plr|consignado|cipa|assedio|sindicato|convencao coletiva|cct|estabilidade|empregado|empregados|funcionario|funcionaria|funcionarios|livro diario|livro caixa|balanco|dre|escrituracao|contabilidade|reserva legal|capital social|contrato social|socio|socios|quotas|lgpd|dados pessoais|multa|multas|prazo|vencimento|vence|obrigatorio|obrigada|obrigado|declaracao|exclusao|microempresa|pequeno porte|base de calculo|atacadista|demonstrac\w+|sociedade|falta|faltou|faltar|vazou|vazamento|dados? de clientes?|obrigac\w+|contribuinte|comite gestor|produtor rural|madrugada|patrao|empregador|meu horario|exames?|admissional|demissional|aso|cat|limitada|ltda|lucros?|prejuizos?|encarregado|dpo|coaf|descontar|saque aniversario|data base|dissidio|condominio|aluguel|locacao|emissor nacional|faleceu|falecimento)\b/;
const SO_CONVERSA = /^ ?(oi|ola|bom dia|boa tarde|boa noite|tudo bem|obrigad[oa]|valeu|ok|certo|entendi|beleza|quem e voce|qual seu nome|tchau|ate logo|teste|me ouve|ta me ouvindo)[ a-z]{0,25}$/;

export function ehPerguntaDeLei(mensagem: string, historico: Fala[] = []): boolean {
  const n = normalizarPergunta(mensagem.slice(0, 4000)); if (SO_CONVERSA.test(n)) return false;
  if (DE_LEI.test(n)) return true;
  return pareceSeguimento(mensagem) && historico.some((h) => h.role === 'user' && DE_LEI.test(normalizarPergunta(h.content)));
}

const REGIME = /\b(simples|mei|simei|presumido|lucro real|real|domestic[oa]|produtor rural|autonomo|pessoa fisica)\b/;
const LUGAR = /\b(goias|goiania|go|sp|sao paulo|mg|minas|df|brasilia|ba|bahia|pr|parana|rj|rio de janeiro|sc|rs|mt|ms|mato grosso|to|tocantins|es|pe|ce|ma|pa|am|anapolis|aparecida|interestadual|outro estado|municipio de|cidade de|cada estado|estados)\b/;
const TRIBUTO = /\b(icms|iss|pis|cofins|irpj|csll|irrf|ipva|itcd|iptu|ibs|cbs|ipi|inss|fgts|das|renda|heranca|seletivo|dividendo|dividendos)\b/;
export type Falta = { falta: string; pergunta: string };
const REGRAS: { falta: string; re: RegExp; tem?: RegExp; max: number; pergunta: string }[] = [
  { falta: 'regime', re: /\b(quanto|qual|quais|que)\b.*\b(impostos?|tributos?)\b.*\b(pag[oa]r?|paga|devo|tenho)\b|\b(quanto)\b.*\bpag[oa]\b.*\bimpostos?\b|\b(qual|quais) (o |os )?impostos? (d?a )?(minha|nossa|essa) empresa\b/, tem: new RegExp(`${REGIME.source}|${TRIBUTO.source}`), max: 9, pergunta: 'A empresa é do Simples, MEI, Lucro Presumido ou Lucro Real? O imposto muda conforme o regime.' },
  { falta: 'uf', re: /\b(aliquota|quanto|percentual|taxa|porcentagem)\b.*\bicms\b|\bicms\b.*\b(aliquota|quanto|percentual|taxa)\b/, tem: new RegExp(`${LUGAR.source}|\\b(st|simples|credito|importacao|exportacao|kandir|prazo|vence|multa|beneficio|isencao|base|frete|difal|diferimento|energia|combustivel|transferencia)\\b`), max: 7, pergunta: 'Em qual estado é a venda, e ela fica no estado ou vai para outro? A alíquota do ICMS muda de estado para estado.' },
  { falta: 'municipio', re: /\biss\b.*\baliquota\b|\baliquota\b.*\biss\b|\bquanto (e|fica) (o )?iss\b/, tem: new RegExp(`${LUGAR.source}|\\b(maxim[oa]|minim[oa]|simples|teto)\\b`), max: 8, pergunta: 'Qual é o serviço e em que cidade? Cada município define a alíquota do ISS, entre 2% e 5%.' },
  { falta: 'atividade', re: /\bqual (e )?(o )?anexo\b|\bqual anexo\b/, tem: /\b(comercio|loja|industria|fabrica|servicos? de|limpeza|vigilancia|medic\w+|clinica|advoca\w+|engenh\w+|contab\w+|restaurante|transporte|academia|salao|software|programa\w*|dentista|psicolog\w+|obra|construcao|mercado|farmacia|oficina)\b/, max: 11, pergunta: 'O que a empresa faz (atividade ou CNAE)? O anexo do Simples depende da atividade.' },
  { falta: 'produto', re: /\b(esse|este|meu|desse|deste|o|um) produto\b.*\b(st|substituicao|monofasic\w+|isento|cest|imposto|paga)\b/, tem: /\d{4}|\bncm \d/, max: 10, pergunta: 'Qual é o produto (nome ou NCM) e o estado? A regra depende do item.' },
  { falta: 'servico', re: /^ (eu )?(tem|tenho|precisa|preciso|devo|deve) (que )?(de )?(reter|retencao|fazer retencao) $/, max: 6, pergunta: 'Qual é o serviço da nota e o regime de quem presta? A retenção depende disso.' },
  { falta: 'situacao', re: /^ (eu )?(posso|pode|da pra) (demitir|mandar embora|dispensar)( (ele|ela|o|a|meu|minha|um|uma)?( (funcionario|funcionaria|empregado|empregada))?)? $/, max: 7, pergunta: 'Há alguma situação especial: gravidez, acidente de trabalho, afastamento, CIPA ou contrato de experiência? Isso muda a resposta.' },
  { falta: 'situacao', re: /\bquanto\b.*\brescisao\b|\brescisao\b.*\bquanto\b/, tem: /\b(sem justa|justa causa|pedido|pediu|acordo|experiencia|salario|r|reais|prazo|dias|\d{3,})\b/, max: 7, pergunta: 'Qual foi o motivo da saída (sem justa causa, pedido, acordo ou justa causa), a data de entrada e o salário?' },
  { falta: 'evento', re: /\b(prazo|quando|ate que dia|vence)\b.*\besocial\b|\besocial\b.*\b(prazo|quando|vence)\b/, tem: /\b(s ?\d{4}|folha|fechamento|sem movimento|admiss\w+|admit\w+|contrat\w+|registr\w+|demiss\w+|demit\w+|desligamento|rescis\w+|afasta\w+|atestado|ferias|acidente|cat|aso|exames?|13|decimo|jornada|6x1|processo|acordo|salario|cargo|estagi\w+|domestic\w+|reintegra\w+|alterac\w+|pagamentos?|multa)\b/, max: 9, pergunta: 'Qual evento você precisa enviar: admissão, folha, afastamento, acidente, exame, alteração ou desligamento? Cada um tem o seu prazo.' },
  { falta: 'atestado', re: /\b(informar|mandar|enviar|lancar|mando|informo|envio)\b.*\batestado\b.*\besocial\b|\besocial\b.*\batestado\b/, tem: /\b(\d+|um|dois|tres|quinze|doenca|gripe|acidente|trabalho|poucos)\b/, max: 11, pergunta: 'De quantos dias é o atestado, e foi doença comum ou acidente ou doença do trabalho? A obrigação e o prazo mudam.' },
  { falta: 'desconto', re: /^ (eu )?(posso|pode|da pra) descontar( (dele|dela|isso|do funcionario|da funcionaria|do empregado))? $/, max: 6, pergunta: 'Descontar o quê: falta, prejuízo ou dano, adiantamento, vale-transporte, aviso prévio ou empréstimo? Cada um tem uma regra.' },
  { falta: 'ferias', re: /^ (ele |ela |o funcionario |a funcionaria )?tem direito (a |as )?ferias $/, max: 6, pergunta: 'Qual é o caso: saiu da empresa (por qual motivo), ficou afastado pelo INSS ou teve muitas faltas? E há quanto tempo trabalha aí?' },
  { falta: 'decimo', re: /^ (ele |ela |o funcionario |a funcionaria )?(recebe|tem direito ao?|ganha) (o )?(13|decimo terceiro)( proporcional)? $/, max: 7, pergunta: 'Ele continua na empresa ou saiu? Se saiu, foi sem justa causa, pedido, acordo, fim de contrato ou justa causa?' },
  { falta: 'assunto', re: /^ (e )?(qual|quais|quando|quanto) (e |sao |foi )?(o |a |os |as |de )?(prazo|prazos|multa|multas|valor|vencimento|data|aliquota|vence|percentual)( (disso|dele|dela|agora|certo|certa))? $/, max: 6, pergunta: 'De qual obrigação ou imposto você quer saber?' },
];
/** Quando falta um dado que muda a resposta, devolve UMA pergunta curta. Não insiste: se já perguntou, segue. */
export function dadoQueFalta(mensagem: string, historico: Fala[] = [], contexto: { regime?: string; uf?: string; municipio?: string } = {}): Falta | null {
  const n = normalizarPergunta(mensagem); const qtd = n.trim().split(' ').length;
  const ultima = [...historico].reverse().find((h) => h.role === 'assistant')?.content ?? '';
  if (REGRAS.some((r) => ultima.includes(r.pergunta))) return null;
  const antes = normalizarPergunta(historico.filter((h) => h.role === 'user').map((h) => h.content).join(' . '));
  for (const r of REGRAS) {
    if (qtd > r.max || !r.re.test(n) || r.tem?.test(n)) continue;
    if (r.falta === 'regime' && (contexto.regime || REGIME.test(antes))) continue;
    if (r.falta === 'uf' && (contexto.uf || LUGAR.test(antes))) continue;
    if (r.falta === 'municipio' && (contexto.municipio || LUGAR.test(antes))) continue;
    if (['assunto', 'situacao', 'desconto', 'ferias', 'decimo'].includes(r.falta) && historico.length) continue; // a conversa já diz do que se trata
    return { falta: r.falta, pergunta: r.pergunta };
  }
  return null;
}

/** Texto que vai para a busca: a pergunta e, se ela for continuação, o assunto que vinha antes. */
export function consultaComConversa(mensagem: string, historico: Fala[] = []): string {
  const ultimaFalaDela = [...historico].reverse().find((h) => h.role === 'assistant')?.content ?? '';
  const respondendo = REGRAS.some((r) => ultimaFalaDela.includes(r.pergunta));
  if (!historico.length || !(respondendo || pareceSeguimento(mensagem) || termos(mensagem).length < 4)) return mensagem;
  const antes = historico.filter((h) => h.role === 'user').slice(-2).map((h) => h.content.slice(0, 300)).join(' ');
  return `${mensagem} ${antes}`.slice(0, 1000);
}

/** "O que mudou esta semana?", "novidades", "notícias da receita". Devolve quantos dias olhar. */
export function pedeNovidades(mensagem: string): number | null {
  const n = normalizarPergunta(mensagem); if (n.split(' ').length > 18) return null;
  if (!/\b(o que (mudou|tem de novo|ha de novo|saiu)|novidades?|noticias?|ultimas? mudancas?|mudancas? (da|na) (semana|lei|legislacao)|saiu alguma coisa)\b/.test(n)) return null;
  if (/\b(hoje|ontem)\b/.test(n)) return 2; if (/\b(mes|30 dias)\b/.test(n)) return 31; if (/\b(quinzena|15 dias)\b/.test(n)) return 15; return 7;
}
