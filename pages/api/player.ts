import type { NextApiRequest, NextApiResponse } from 'next';
import { getRiotApiKey } from '@/server/env';
import { enforceRateLimit } from '@/server/http/rateLimit';
import {
  normalizePlatform,
  normalizeRegion,
  normalizeRiotIdPart,
} from '@/server/http/validation';
import { getPlayerProfile } from '@/server/ranking/getPlayerProfile';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  if (!enforceRateLimit(req, res, 'player', { limit: 20, windowMs: 60_000 })) {
    return;
  }

  const gameName = normalizeRiotIdPart(req.query.gameName, 64);
  const tagLine = normalizeRiotIdPart(req.query.tagLine, 16);
  const region = normalizeRegion(req.query.region ?? 'americas');
  const platform = normalizePlatform(req.query.platform ?? 'br1');

  if (!gameName || !tagLine) {
    return res.status(400).json({ error: 'gameName e tagLine são obrigatórios' });
  }

  if (!region || !platform) {
    return res.status(400).json({ error: 'region ou platform inválida' });
  }

  const apiKey = getRiotApiKey();
  if (!apiKey) {
    return res.status(500).json({ error: 'Chave RIOT_API_KEY ausente' });
  }

  try {
    const player = await getPlayerProfile({ apiKey, gameName, tagLine, region, platform });
    return res.status(200).json(player);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao buscar jogador';
    console.error('Erro ao buscar jogador:', err);
    return res.status(502).json({ error: message });
  }
}
