import { timingSafeEqual } from 'crypto';
import type { NextApiRequest, NextApiResponse } from 'next';
import { enforceRateLimit } from '@/server/http/rateLimit';

let warnedAdmin = false;
let warnedCron = false;

function safeEqual(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function readSecret(req: NextApiRequest): string {
  const authorization = req.headers.authorization;
  if (typeof authorization === 'string' && authorization.startsWith('Bearer ')) {
    return authorization.slice('Bearer '.length).trim();
  }

  const header = req.headers['x-admin-secret'];
  if (typeof header === 'string') return header.trim();
  return '';
}

function isSameOrigin(req: NextApiRequest): boolean {
  if (req.headers['sec-fetch-site'] === 'same-origin') return true;

  const host = req.headers.host;
  const origin = req.headers.origin || req.headers.referer;

  if (!origin) {
    // Sem Origin/Referer não há como validar a origem (ex.: curl). Em produção
    // isso é bloqueado; em desenvolvimento é liberado para facilitar testes.
    return process.env.NODE_ENV !== 'production';
  }

  if (!host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Protege rotas administrativas (atualização de ranking e refresh de partidas).
 *
 * - Com `ADMIN_API_SECRET` definido, exige `Authorization: Bearer <secret>`
 *   (ou o header `x-admin-secret`). É o modo recomendado.
 * - Sem o secret, cai para a proteção "same-origin" + rate limit, mantendo o
 *   funcionamento da interface sem configuração adicional.
 */
export function requireAdmin(req: NextApiRequest, res: NextApiResponse): boolean {
  if (!enforceRateLimit(req, res, 'admin', { limit: 20, windowMs: 60_000 })) {
    return false;
  }

  const secret = (process.env.ADMIN_API_SECRET || '').trim();

  if (secret) {
    if (!safeEqual(readSecret(req), secret)) {
      res.status(401).json({ error: 'Não autorizado.' });
      return false;
    }
    return true;
  }

  if (!isSameOrigin(req)) {
    res.status(403).json({
      error: 'Requisição bloqueada. Configure ADMIN_API_SECRET para chamadas externas.',
    });
    return false;
  }

  if (!warnedAdmin) {
    console.warn(
      '[auth] ADMIN_API_SECRET não configurado: usando proteção same-origin + rate limit.'
    );
    warnedAdmin = true;
  }

  return true;
}

/**
 * Protege a rota de cron. Quando `CRON_SECRET` está definido, a Vercel envia
 * automaticamente `Authorization: Bearer <CRON_SECRET>` nas execuções agendadas.
 * Sem o secret, a rota continua acessível (com rate limit) para não quebrar o cron.
 */
export function requireCron(req: NextApiRequest, res: NextApiResponse): boolean {
  if (!enforceRateLimit(req, res, 'cron', { limit: 10, windowMs: 60_000 })) {
    return false;
  }

  const secret = (process.env.CRON_SECRET || '').trim();

  if (secret) {
    if (!safeEqual(readSecret(req), secret)) {
      res.status(401).json({ error: 'Não autorizado.' });
      return false;
    }
    return true;
  }

  if (!warnedCron) {
    console.warn('[auth] CRON_SECRET não configurado: a rota de cron está sem segredo.');
    warnedCron = true;
  }

  return true;
}
