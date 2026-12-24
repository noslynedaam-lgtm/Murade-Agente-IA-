// Rotas de servidor para servidor: o Fiscal, o DP e o Contábil buscam aqui as leis e novidades. Sem dado de cliente na ida nem na volta.
// Entrada: x-murade-consultor-token (MURADE_CONSULTOR_TOKEN) ou Authorization: Bearer (MURADE_INTEGRATION_TOKEN).
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { Guarda } from '../guarda';
import { tokenConfere } from '../consultor/rotas';
import { montarAvisos, ReservasDeAviso, SISTEMAS, somarDias, type Sistema } from './avisos';
import { CANAIS, NOME_ASSUNTO, type Novidades } from './novidades';

export const FONTES: Record<string, string> = Object.fromEntries(CANAIS.map((c) => [c.id, c.nome]));
export function registrarRotasAvisos(app: Express, d: { novidades: Novidades; guarda: Guarda; env?: Record<string, string | undefined> }) {
  const env = d.env ?? process.env; const reservas = new ReservasDeAviso(d.guarda);
  const auth = (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store'); const c = env.MURADE_CONSULTOR_TOKEN?.trim() ?? ''; const i = env.MURADE_INTEGRATION_TOKEN?.trim() ?? '';
    if (!c && !i) { res.status(503).json({ sucesso: false, motivo: 'Falta a chave entre sistemas neste servidor.' }); return; }
    const veioC = req.header('x-murade-consultor-token') ?? ''; const veioI = /^Bearer (.+)$/.exec(req.header('authorization') ?? '')?.[1] ?? '';
    if ((veioC && tokenConfere(veioC, c)) || (veioI && tokenConfere(veioI, i))) { next(); return; }
    res.status(401).json({ sucesso: false, motivo: 'Chave entre sistemas inválida ou ausente.' });
  };
  const sistemaDe = (v: unknown): Sistema | null => (SISTEMAS as readonly string[]).includes(String(v)) ? (v as Sistema) : null;

  app.get('/api/consultor/leis-novidades', auth, (req, res) => {
    const sistema = sistemaDe(req.query.sistema); if (!sistema) { res.status(400).json({ sucesso: false, motivo: 'Informe sistema=fiscal, dp ou contabil.' }); return; }
    const hoje = d.novidades.hoje(); const pedida = String(req.query.desde ?? ''); const minima = somarDias(hoje, -366);
    const desde = /^\d{4}-\d{2}-\d{2}$/.test(pedida) && Number.isFinite(Date.parse(pedida)) ? (pedida < minima ? minima : pedida) : somarDias(hoje, -90);
    const canais = CANAIS.map((c) => ({ nome: c.nome, ok: d.novidades.estado.canais[c.id]?.ok ?? null, quando: d.novidades.estado.canais[c.id]?.quando ?? null }));
    // "Última leitura" = última vez que algum canal foi lido DE VERDADE. Todos falhando não conta como leitura.
    const ultimaLeitura = canais.filter((c) => c.ok && c.quando).map((c) => c.quando!).sort().at(-1) ?? null;
    res.json({ sucesso: true, versao: 1, sistema, hoje, desde, ultimaLeitura, canais, itens: montarAvisos(d.novidades.estado.itens, sistema, { hoje, desde, nomeFonte: (f) => FONTES[f] ?? 'Fonte oficial', nomeAssunto: (a) => NOME_ASSUNTO[a] }) });
  });

  const corpo = (req: Request) => { const b = req.body ?? {}; const sistema = sistemaDe(b.sistema); const chave = typeof b.chave === 'string' && /^[a-z0-9-]{4,60}$/.test(b.chave) ? b.chave : ''; const pessoas = Array.isArray(b.pessoas) && b.pessoas.length <= 2000 && b.pessoas.every((p: unknown) => typeof p === 'string' && /^[a-f0-9]{64}$/.test(p)) ? (b.pessoas as string[]) : null; return sistema && chave && pessoas ? { sistema, chave, pessoas } : null; };
  const json = express.json({ limit: '300kb' });
  app.post('/api/consultor/leis-avisos/reservar', auth, json, async (req, res) => { const c = corpo(req); if (!c) { res.status(400).json({ sucesso: false, motivo: 'Pedido inválido.' }); return; } res.json({ sucesso: true, liberadas: await reservas.reservar(c.chave, c.sistema, c.pessoas) }); });
  app.post('/api/consultor/leis-avisos/devolver', auth, json, async (req, res) => { const c = corpo(req); if (!c) { res.status(400).json({ sucesso: false, motivo: 'Pedido inválido.' }); return; } await reservas.devolver(c.chave, c.sistema, c.pessoas); res.json({ sucesso: true }); });
}
