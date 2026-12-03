import type { NextApiRequest, NextApiResponse } from 'next';
import { requireCron } from '@/server/auth/admin';
import { runMatchesSync } from '@/server/handlers/matchesSync';

export const config = {
  maxDuration: 300,
};

/**
 * Cron noturno de histórico (04:00 em America/Sao_Paulo).
 *
 * Percorre os jogadores com orçamento de tempo e cursor; o próximo run
 * continua de onde parou. Também recalcula `weekly_stats`.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  if (!requireCron(req, res)) return;

  return runMatchesSync(res);
}
