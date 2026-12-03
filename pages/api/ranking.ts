import type { NextApiRequest, NextApiResponse } from 'next';
import { enforceRateLimit } from '@/server/http/rateLimit';
import { getRanking } from '@/server/ranking/getRanking';
import { getRankingLastUpdated } from '@/server/ranking/getRankingLastUpdated';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  if (!enforceRateLimit(req, res, 'ranking', { limit: 60, windowMs: 60_000 })) {
    return;
  }

  try {
    const [players, lastUpdated] = await Promise.all([
      getRanking(),
      getRankingLastUpdated(),
    ]);

    return res.status(200).json({
      players,
      updatedAt: lastUpdated ? lastUpdated.toISOString() : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar ranking';
    console.error('Erro ao buscar ranking:', err);
    return res.status(500).json({ error: message });
  }
}
