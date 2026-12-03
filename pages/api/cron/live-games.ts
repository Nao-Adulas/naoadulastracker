import type { NextApiRequest, NextApiResponse } from 'next';
import { requireCron } from '@/server/auth/admin';
import { runLiveGamesSync } from '@/server/handlers/liveGamesSync';

export const config = {
  maxDuration: 30,
};

/**
 * Cron de partidas ao vivo. Deve ser chamado a cada 1 minuto por um agendador
 * externo (Vercel Hobby não permite intervalo menor que 1x/dia).
 *
 * URL: /api/cron/live-games
 * Header: Authorization: Bearer <CRON_SECRET>
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  if (!requireCron(req, res)) return;

  return runLiveGamesSync(res);
}
