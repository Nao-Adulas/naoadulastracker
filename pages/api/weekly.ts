import type { NextApiRequest, NextApiResponse } from 'next';
import { enforceRateLimit } from '@/server/http/rateLimit';
import { getWeeklyStats } from '@/server/ranking/getWeeklyStats';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  if (!enforceRateLimit(req, res, 'weekly', { limit: 60, windowMs: 60_000 })) {
    return;
  }

  try {
    const data = await getWeeklyStats();
    return res.status(200).json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar weekly stats';
    console.error('Erro ao carregar weekly stats:', err);
    return res.status(500).json({ error: message });
  }
}
