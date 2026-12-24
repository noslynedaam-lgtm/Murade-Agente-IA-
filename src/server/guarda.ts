// Guarda simples (chave → conteúdo) para as leis baixadas e as notícias. Ordem: Postgres (só se houver DATABASE_URL) → pasta temporária → nada.
// Nada depende dela para funcionar: se tudo falhar, o robô baixa de novo e a partida embutida continua valendo. Não tem relação com o login.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';

export interface Guarda { tipo: 'postgres' | 'pasta'; ler(chave: string): Promise<Buffer | null>; gravar(chave: string, valor: Buffer): Promise<void> }
const LIMITE = 12 * 1024 * 1024;

export function criarGuardaPasta(pasta = process.env.AGENTE_PASTA_DADOS || path.join(os.tmpdir(), 'rumvex-agente')): Guarda {
  const arq = (c: string) => path.join(pasta, `${c.replace(/[^a-z0-9-]/gi, '_').slice(0, 60)}-${crypto.createHash('sha1').update(c).digest('hex').slice(0, 8)}.bin`);
  return {
    tipo: 'pasta',
    async ler(c) { try { return await fs.readFile(arq(c)); } catch { return null; } },
    async gravar(c, v) { if (v.length > LIMITE) return; try { await fs.mkdir(pasta, { recursive: true, mode: 0o700 }); const t = `${arq(c)}.${process.pid}.tmp`; await fs.writeFile(t, v, { mode: 0o600 }); await fs.rename(t, arq(c)); } catch (e) { console.error('[guarda] pasta:', (e as Error)?.message); } },
  };
}

export function criarGuarda(env: Record<string, string | undefined> = process.env): Guarda {
  const pasta = criarGuardaPasta(env.AGENTE_PASTA_DADOS || undefined); const url = env.DATABASE_URL; if (!url) return pasta;
  const pool = new pg.Pool({ connectionString: url, max: 2, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30_000, statement_timeout: 15_000, ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false } });
  pool.on('error', (e) => console.error('[guarda] banco:', e.message));
  let pronto: Promise<unknown> | null = null;
  const preparar = () => (pronto ??= pool.query('CREATE TABLE IF NOT EXISTS agente_guarda(chave text PRIMARY KEY, valor bytea NOT NULL, quando timestamptz NOT NULL DEFAULT now())').catch((e) => { pronto = null; throw e; }));
  return {
    tipo: 'postgres',
    async ler(c) { try { await preparar(); const r = await pool.query('SELECT valor FROM agente_guarda WHERE chave=$1', [c]); if (r.rowCount) return r.rows[0].valor as Buffer; } catch (e) { console.error('[guarda] banco indisponível, usando a pasta:', (e as Error)?.message); } return pasta.ler(c); },
    async gravar(c, v) { if (v.length > LIMITE) return; await pasta.gravar(c, v); try { await preparar(); await pool.query('INSERT INTO agente_guarda(chave,valor) VALUES($1,$2) ON CONFLICT(chave) DO UPDATE SET valor=EXCLUDED.valor, quando=now()', [c, v]); } catch (e) { console.error('[guarda] banco não gravou:', (e as Error)?.message); } },
  };
}
