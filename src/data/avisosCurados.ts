// Avisos conferidos pela equipe na página oficial. O registro curado MANDA sobre a classificação automática e junta as notícias repetidas do mesmo assunto.
// "ajustado" só recebe um sistema depois que alguém da equipe CONFERIU a mudança naquele sistema já no ar (quem e quando). Sem isso a tela diz "Estamos conferindo no sistema".
import type { Nivel, Sistema } from '../server/leis/avisos';
export type Curado = {
  chave: string; assunto: string; titulo: string; resumo: string; link: string; fonte: string; data: string;
  /** Texto que a pessoa lê em "Desde quando". */
  desdeQuando: string; vigencia: string;
  niveis: Partial<Record<Sistema, Nivel>>;
  oQueFazer: string[]; fazerNoSistema?: Partial<Record<Sistema, string[]>>;
  /** A mudança mexe em conta, prazo ou documento do próprio sistema. */
  afeta: Sistema[]; ajustado: Partial<Record<Sistema, { por: string; em: string }>>;
  /** Notícias do mesmo assunto (título sem acento, minúsculo) publicadas entre estas datas não viram outro aviso. */
  mesmo: RegExp; de: string; ate: string; conferidoEm: string;
};
export const AVISOS_CURADOS: Curado[] = [
  {
    chave: 'reforma-marco-2027', assunto: 'Reforma tributária', titulo: 'Adiada para 1º/3/2027 a cobrança de CBS, IBS e Imposto Seletivo',
    resumo: 'A Receita Federal e o Comitê Gestor do IBS adiaram o começo da cobrança, que seria em janeiro. Até 28/2/2027 continuam PIS/Cofins, IPI e IOF-Seguros, com as mesmas regras. O destaque de CBS e IBS nas notas segue, mas até lá é só teste.',
    link: 'https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/dezembro/comunicado-conjunto-receita-federal-do-brasil-2013-rfb-e-comite-gestor-do-ibs-2013-cgibs', fonte: 'receita', data: '2026-12-24',
    desdeQuando: 'Cobrança a partir de 1º/3/2027. Janeiro e fevereiro de 2027 ficam com as regras atuais.', vigencia: '2027-03-01',
    niveis: { fiscal: 'urgente', dp: 'urgente', contabil: 'urgente' },
    oQueFazer: ['Em janeiro e fevereiro de 2027, continue apurando e pagando PIS/Cofins, IPI e IOF-Seguros como hoje.', 'Continue destacando CBS e IBS nas notas. A partir de 1º/1/2027 o destaque usa as alíquotas de 10,4% (CBS) e 0,1% (IBS), com as reduções que houver, sem cobrança até 28/2.', 'Empresa do Simples que não optou pelo regime regular de CBS e IBS não muda nada até 28/2/2027.', 'Avise os clientes que já tinham sido orientados para janeiro.'],
    fazerNoSistema: { dp: ['O comunicado não trata da folha de pagamento.', 'Use este aviso para responder aos clientes que perguntarem sobre a reforma.'] },
    afeta: ['fiscal', 'contabil'], ajustado: {},
    mesmo: /adia\w*.*(reforma|\bibs\b|\bcbs\b)|(reforma|\bibs\b|\bcbs\b).*adia\w*/, de: '2026-12-10', ate: '2026-12-31', conferidoEm: '2026-12-24',
  },
  {
    chave: 'salario-minimo-2027', assunto: 'Departamento pessoal', titulo: 'Salário mínimo de 2027: R$ 1.743,00',
    resumo: 'O Decreto 13.219 fixou o salário mínimo em R$ 1.743,00 por mês a partir de 1º/1/2027, ou R$ 58,10 por dia. A hora vale R$ 8,30 e passa a R$ 8,72 em 16/12/2027.',
    link: 'https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/decreto/d13219.htm', fonte: 'planalto', data: '2026-12-23',
    desdeQuando: 'A partir de 1º/1/2027.', vigencia: '2027-01-01', niveis: { dp: 'urgente', fiscal: 'importante', contabil: 'importante' },
    oQueFazer: ['Use R$ 1.743,00 nos cálculos de 2027 que têm o salário mínimo como base.'],
    fazerNoSistema: {
      dp: ['Confira quem ganha menos de R$ 1.743,00 e reajuste a partir da folha de janeiro de 2027.', 'Confira também empregados domésticos e quem recebe por hora ou por dia.', 'Antes de fechar janeiro, espere a portaria com a tabela do INSS e do salário-família de 2027.'],
      fiscal: ['O INSS do MEI é calculado sobre o salário mínimo, então o DAS-MEI de 2027 muda. Use o valor que sair no Portal do Simples Nacional.'],
      contabil: ['Atualize as provisões e os orçamentos de folha de 2027 dos clientes que pagam o salário mínimo.'],
    },
    afeta: ['dp'], ajustado: {}, mesmo: /decreto n?o? ?13 ?219|(novo|valor|reajuste).*salario minimo|salario minimo.*2027/, de: '2026-12-20', ate: '2027-01-31', conferidoEm: '2026-12-24',
  },
  {
    chave: 'prazo-cbs-ibs-2027', assunto: 'Reforma tributária', titulo: 'Prazo maior para pagar CBS e IBS em 2027',
    resumo: 'O Ato Conjunto 15/2026 deixa pagar um valor estimado até o último dia útil do mês seguinte e o saldo no segundo mês. Este ato é anterior ao adiamento da cobrança para 1º/3/2027.',
    link: 'https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/dezembro/receita-federal-e-comite-gestor-ampliam-prazo-para-pagar-cbs-e-ibs-de-janeiro-a-outubro-de-2027', fonte: 'receita', data: '2026-12-16',
    desdeQuando: 'Vale quando a cobrança começar, em 1º/3/2027.', vigencia: '2027-03-01', niveis: { fiscal: 'importante', contabil: 'importante' },
    oQueFazer: ['Leia junto com o aviso do adiamento: em janeiro e fevereiro de 2027 não há CBS nem IBS a pagar.'], afeta: [], ajustado: {},
    mesmo: /amplia\w* prazo.*(cbs|ibs)/, de: '2026-12-10', ate: '2027-01-15', conferidoEm: '2026-12-24',
  },
  {
    chave: 'notas-reforma-datas', assunto: 'Reforma tributária', titulo: 'Notas com CBS e IBS: novas datas para Simples, aluguel e condomínio',
    resumo: 'O Ato Conjunto 27/2026 mudou o calendário das notas da reforma. Simples que não escolheu o regime regular, aluguel e condomínio começam em 1º/3/2027. Os demais serviços que ainda faltavam na NFS-e começam em 1º/1/2027.',
    link: 'https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/orientacoes-da-reforma-tributaria/cronograma', fonte: 'receita', data: '2026-12-24',
    desdeQuando: '1º/1/2027 ou 1º/3/2027, conforme o documento.', vigencia: '2027-03-01', niveis: { fiscal: 'importante', contabil: 'importante' },
    oQueFazer: ['Veja na página da Receita a data do documento que cada cliente emite.', 'Cliente do Simples que não escolheu o regime regular não muda a nota até 28/2/2027.'], afeta: [], ajustado: {},
    mesmo: /cronograma.*documentos? fisca|ato conjunto.* 27\b/, de: '2026-12-22', ate: '2027-01-31', conferidoEm: '2026-12-25',
  },
];
