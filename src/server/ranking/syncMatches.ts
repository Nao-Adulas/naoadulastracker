import { fetchMatchSummaries } from '@/server/ranking/getMatchHistory';
import {
  getCachedMatches,
  getCachedMatchIds,
  pruneMatches,
  saveMatches,
} from '@/server/ranking/matchCache';
import { fetchMatchIds } from '@/server/riot/matches';
import { getSyncTime, markSync } from '@/server/supabase/syncState';
import type { MatchSummary } from '@/types/match';

function cacheTtlMs(): number {
  const seconds = Number(process.env.MATCH_CACHE_TTL_SECONDS);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : 300) * 1000;
}

export function matchSyncKey(puuid: string): string {
  return `matches:${puuid}`;
}

/**
 * Busca os IDs das últimas partidas na Riot, baixa só as que ainda não estão
 * no Supabase, salva, poda o excesso e devolve o histórico atualizado.
 */
export async function syncPlayerMatches(params: {
  apiKey: string;
  puuid: string;
  region: string;
}): Promise<MatchSummary[]> {
  const { apiKey, puuid, region } = params;

  const matchIds = await fetchMatchIds(apiKey, puuid, region);
  const cachedIds = await getCachedMatchIds(puuid, matchIds);
  const missingIds = matchIds.filter((id) => !cachedIds.has(id));

  if (missingIds.length) {
    const fresh = await fetchMatchSummaries({ apiKey, puuid, region, matchIds: missingIds });
    await saveMatches(puuid, fresh);
  }

  // Poda sempre, inclusive quando não há partidas novas, para reduzir
  // tabelas que já estejam acima do limite.
  await pruneMatches(puuid);
  await markSync(matchSyncKey(puuid));

  return getCachedMatches(puuid);
}

/**
 * Cache-first com TTL: devolve o cache se ele existir e tiver sido
 * sincronizado recentemente; caso contrário, atualiza na Riot.
 */
export async function getMatchesForPlayer(params: {
  apiKey: string;
  puuid: string;
  region: string;
  force?: boolean;
}): Promise<{ matches: MatchSummary[]; source: 'cache' | 'riot'; syncedAt: Date | null }> {
  const key = matchSyncKey(params.puuid);
  const cached = await getCachedMatches(params.puuid);

  if (!params.force && cached.length > 0) {
    const lastSync = await getSyncTime(key);
    const age = lastSync ? Date.now() - lastSync.getTime() : Number.POSITIVE_INFINITY;
    if (age < cacheTtlMs()) {
      return { matches: cached, source: 'cache', syncedAt: lastSync };
    }
  }

  const matches = await syncPlayerMatches(params);
  const syncedAt = await getSyncTime(key);
  return { matches, source: 'riot', syncedAt };
}
