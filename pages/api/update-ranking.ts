import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAdmin } from '@/server/auth/admin';
import { runRankingSync } from '@/server/handlers/rankingSync';

export const config = {
  maxDuration: 120,
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  if (!requireAdmin(req, res)) return;

  return runRankingSync(res);
}
