import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, MessageSquare, RefreshCw } from 'lucide-react';

interface Item { id: string; titulo: string; link: string; fonteNome: string; data: string; semData?: boolean; assunto: string; resumo?: string; nivel?: string }
interface Mudanca { norma: string; titulo: string; quando: string; artigos: string[]; link: string }
interface Canal { nome: string; ok: boolean | null; quando?: string; motivo?: string }
interface Norma { id: string; titulo: string; link: string; origem: 'site' | 'partida' | 'resumo' | 'falta'; lidoEm: string; conferidoEm: string; erro: string; robo: boolean }
interface Situacao { documentos: number; trechos: number; ultimaVolta: string | null; rodando: boolean; normas: Norma[]; prova?: { busca: { total: number; acertos: number }; amostra?: { total: number; acertos: number; revisar: { id: string; pergunta: string }[] } } | null; custoDoMes?: { perguntas: number; semCusto: number; dolar: number } }

const br = (d: string) => d.slice(0, 10).split('-').reverse().join('/');
const PERIODOS = [{ d: 7, t: '7 dias' }, { d: 30, t: '30 dias' }, { d: 90, t: '3 meses' }];
const ORIGEM: Record<Norma['origem'], string> = { site: 'Texto lido no site oficial', partida: 'Texto guardado', resumo: 'Só resumo conferido; o texto inteiro ainda será baixado', falta: 'Ainda não baixada' };

export const NovidadesOficiais: React.FC<{ onAskAgent: (query: string) => void }> = ({ onAskAgent }) => {
  const [dias, setDias] = useState(30); const [assunto, setAssunto] = useState('');
  const [itens, setItens] = useState<Item[]>([]); const [mudancas, setMudancas] = useState<Mudanca[]>([]); const [canais, setCanais] = useState<Canal[]>([]); const [assuntos, setAssuntos] = useState<Record<string, string>>({});
  const [estado, setEstado] = useState<'carregando' | 'ok' | 'erro'>('carregando'); const [situacao, setSituacao] = useState<Situacao | null>(null); const [erroSituacao, setErroSituacao] = useState(false);

  const carregar = useCallback(async () => {
    setEstado('carregando');
    try { const r = await fetch(`/api/novidades?dias=${dias}`, { credentials: 'include' }); const d = await r.json(); if (!r.ok || !d.sucesso) throw new Error('falha'); setItens(d.itens); setMudancas(d.leisMudadas); setCanais(d.canais); setAssuntos(d.assuntos); setEstado('ok'); }
    catch { setEstado('erro'); }
  }, [dias]);
  useEffect(() => { void carregar(); }, [carregar]);

  const lista = useMemo(() => itens.filter((x) => !assunto || x.assunto === assunto), [itens, assunto]);
  const usados = useMemo(() => Object.keys(assuntos).filter((a) => itens.some((x) => x.assunto === a)), [assuntos, itens]);
  const falhos = canais.filter((c) => c.ok === false);
  const abrirSituacao = async (aberto: boolean) => { if (!aberto || situacao) return; setErroSituacao(false); try { const r = await fetch('/api/leis/situacao', { credentials: 'include' }); const d = await r.json(); if (!r.ok || !d.sucesso) throw new Error('falha'); setSituacao(d); } catch { setErroSituacao(true); } };
  const botao = (ativo: boolean) => `min-h-10 px-3 rounded-lg text-sm font-semibold whitespace-nowrap border cursor-pointer ${ativo ? 'bg-[#102a4e] text-white border-[#102a4e]' : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400'}`;

  return (
    <div className="max-w-4xl mx-auto w-full px-2 sm:px-6 py-5">
      <h2 className="text-xl font-bold text-slate-900">Novidades</h2>
      <p className="mt-1 text-sm text-slate-600">Avisos e leis dos sites do governo. O título e o link são oficiais; a frase curta é nossa.</p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Período">
        {PERIODOS.map((p) => <button key={p.d} type="button" aria-pressed={dias === p.d} onClick={() => setDias(p.d)} className={botao(dias === p.d)}>{p.t}</button>)}
      </div>
      {usados.length > 1 && (
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
          <span className="font-semibold">Assunto</span>
          <select value={assunto} onChange={(e) => setAssunto(e.target.value)} className="min-h-10 flex-1 sm:flex-none sm:w-64 rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm">
            <option value="">Todos</option>
            {usados.map((a) => <option key={a} value={a}>{assuntos[a]}</option>)}
          </select>
        </label>
      )}

      {estado === 'carregando' && <p className="mt-6 text-sm text-slate-600" role="status">Carregando novidades…</p>}
      {estado === 'erro' && <div className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><p>Não consegui carregar as novidades agora.</p><button type="button" onClick={() => void carregar()} className="mt-2 inline-flex min-h-10 items-center gap-2 font-semibold underline cursor-pointer"><RefreshCw className="h-4 w-4" /> Tentar de novo</button></div>}

      {estado === 'ok' && (
        <>
          {mudancas.length > 0 && (
            <section className="mt-5 rounded-lg border border-blue-200 bg-blue-50 p-4">
              <h3 className="text-sm font-bold text-blue-950">Textos de lei que mudaram no site oficial</h3>
              <ul className="mt-2 space-y-1.5 text-sm text-slate-800">
                {mudancas.slice(0, 8).map((m) => <li key={`${m.norma}-${m.quando}`}><a href={m.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-800 underline">{m.titulo}</a> em {br(m.quando)}: {m.artigos.slice(0, 8).map((a) => `art. ${a}`).join(', ')}{m.artigos.length > 8 ? ' e outros' : ''}</li>)}
              </ul>
            </section>
          )}
          {lista.length === 0 && <p className="mt-6 text-sm text-slate-600">Nada novo neste período{assunto ? ' para esse assunto' : ''}. Escolha um período maior.</p>}
          <ul className="mt-4 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {lista.map((x) => (
              <li key={x.id} className="p-4">
                <p className="text-xs text-slate-500">{x.semData ? `visto em ${br(x.data)}` : br(x.data)} · {x.fonteNome} · {assuntos[x.assunto] ?? 'Geral'}{x.nivel === 'urgente' && <span className="ml-2 rounded bg-red-700 px-1.5 py-0.5 font-bold text-white">Urgente</span>}</p>
                <p className="mt-1 text-[15px] font-semibold leading-snug text-slate-900 break-words">{x.titulo}</p>
                {x.resumo && <p className="mt-1 text-sm leading-relaxed text-slate-700">{x.resumo}</p>}
                <div className="mt-2 flex flex-wrap gap-x-5 text-sm font-semibold">
                  <a href={x.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 text-blue-800 underline"><ExternalLink className="h-4 w-4" /> Abrir no site oficial</a>
                  <button type="button" onClick={() => onAskAgent(`Explique o que muda para um escritório de contabilidade: ${x.titulo}`)} className="inline-flex min-h-10 items-center gap-1.5 text-slate-700 underline cursor-pointer"><MessageSquare className="h-4 w-4" /> Perguntar à Vex</button>
                </div>
              </li>
            ))}
          </ul>
          {falhos.length > 0 && <p className="mt-3 text-xs text-amber-800">Sem leitura na última volta: {falhos.map((c) => c.nome).join(', ')}. As notícias antigas desses sites continuam na lista.</p>}

          <details className="mt-6 rounded-lg border border-slate-200 bg-white" onToggle={(e) => void abrirSituacao((e.target as HTMLDetailsElement).open)}>
            <summary className="min-h-11 cursor-pointer px-4 py-3 text-sm font-bold text-slate-900">Leis que a Vex conhece e quando foram lidas</summary>
            <div className="border-t border-slate-200 p-4 text-sm">
              {erroSituacao && <p className="text-amber-800">Não consegui carregar agora. Feche e abra de novo.</p>}
              {!situacao && !erroSituacao && <p className="text-slate-600" role="status">Carregando…</p>}
              {situacao && (
                <>
                  <p className="text-slate-700">{situacao.documentos.toLocaleString('pt-BR')} documentos. {situacao.rodando ? 'O robô está lendo os sites agora.' : situacao.ultimaVolta ? `Última conferência nos sites: ${br(situacao.ultimaVolta)}.` : 'O robô ainda não terminou a primeira conferência.'}</p>
                  {situacao.prova && <p className="mt-1 text-slate-700">Prova da busca: {situacao.prova.busca.acertos} de {situacao.prova.busca.total}.{situacao.prova.amostra ? ` Amostra com a inteligência: ${situacao.prova.amostra.acertos} de ${situacao.prova.amostra.total}; ${situacao.prova.amostra.revisar.length} para revisar.` : ''}</p>}
                  {situacao.custoDoMes && <p className="mt-1 text-slate-700">Desde que o serviço ligou, neste mês: {situacao.custoDoMes.perguntas} perguntas, {situacao.custoDoMes.semCusto} sem custo, US$ {situacao.custoDoMes.dolar.toFixed(3)} estimados.</p>}
                  <ul className="mt-3 divide-y divide-slate-100">
                    {situacao.normas.map((n) => (
                      <li key={n.id} className="py-2">
                        <a href={n.link} target="_blank" rel="noopener noreferrer" className="font-semibold text-blue-800 underline break-words">{n.titulo}</a>
                        <p className="text-xs text-slate-600">{ORIGEM[n.origem]}{n.lidoEm ? ` em ${br(n.lidoEm)}` : ''}{n.conferidoEm && n.conferidoEm !== n.lidoEm ? `, conferido em ${br(n.conferidoEm)}` : ''}.{!n.robo ? ' Este site não deixa o robô ler; a conferência é manual.' : n.erro ? ' Na última tentativa o site não respondeu bem; vale o texto anterior.' : ''}</p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </details>
        </>
      )}
    </div>
  );
};
