import type { NextApiRequest, NextApiResponse } from 'next';
import { requireAdmin } from '@/server/auth/admin';
import { getRiotApiKey } from '@/server/env';
import { enforceRateLimit } from '@/server/http/rateLimit';
import { normalizePage, normalizePuuid, normalizeRegion } from '@/server/http/validation';
import { getCachedMatchesPage } from '@/server/ranking/matchCache';
import { getMatchesForPlayer } from '@/server/ranking/syncMatches';

export const config = {
  maxDuration: 120,
};

// GET    -> leitura paginada do histórico salvo no Supabase.
// POST   -> atualização manual: compara com a Riot e devolve a página 1.
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método não permitido' });
  }

  if (!enforceRateLimit(req, res, 'matches', { limit: 30, windowMs: 60_000 })) {
    return;
  }

  const puuid = normalizePuuid(req.query.puuid);
  const region = normalizeRegion(req.query.region ?? 'americas');
  const page = req.method === 'POST' ? 1 : normalizePage(req.query.page, 1);

  if (!puuid) {
    return res.status(400).json({ error: 'puuid inválido ou ausente' });
  }

  if (!region) {
    return res.status(400).json({ error: 'region inválida' });
  }

  if (req.method === 'POST' && !requireAdmin(req, res)) {
    return;
  }

  const apiKey = getRiotApiKey();
  if (!apiKey) {
    return res.status(500).json({ error: 'Chave RIOT_API_KEY ausente' });
  }

  try {
    const result = await getMatchesForPlayer({
      apiKey,
      puuid,
      region,
      page,
      force: req.method === 'POST',
    });

    return res.status(200).json({
      matches: result.matches,
      page: result.page,
      totalPages: result.totalPages,
      total: result.total,
      source: result.source,
      syncedAt: result.syncedAt ? result.syncedAt.toISOString() : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao carregar histórico';

    // Se a Riot falhar mas já existe cache, entrega a página pedida como stale.
    const cached = await getCachedMatchesPage(puuid, page).catch(() => null);
    if (cached && cached.matches.length > 0) {
      console.error('Erro ao atualizar partidas; devolvendo cache:', err);
      return res.status(200).json({
        ...cached,
        source: 'cache',
        stale: true,
        warning: 'Não foi possível atualizar na Riot; exibindo o último histórico salvo.',
      });
    }

    console.error('Erro ao carregar histórico:', err);
    return res.status(502).json({ error: message });
  }
}
