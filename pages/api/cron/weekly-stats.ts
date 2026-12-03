import type { NextApiRequest, NextApiResponse } from 'next';
import { requireCron } from '@/server/auth/admin';
import { runWeeklyStatsSync } from '@/server/handlers/weeklyStatsSync';

export const config = {
  maxDuration: 60,
};

/**
 * Cron semanal: domingo 00:01 em America/Sao_Paulo (1 3 * * 0 em UTC).
 * Recalcula a semana anterior e a atual a partir de `player_matches`.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  if (!requireCron(req, res)) return;

  return runWeeklyStatsSync(res);
}
