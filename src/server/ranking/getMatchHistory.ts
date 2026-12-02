import { mapWithConcurrency } from '@/server/http/concurrency';
import { MATCH_REQUEST_DELAY_MS, sleep } from '@/server/http/sleep';
import { mapMatchDto } from '@/server/mappers/matchMapper';
import { fetchMatchById, fetchMatchIds } from '@/server/riot/matches';
import type { MatchSummary } from '@/types/match';

const MATCH_FETCH_CONCURRENCY = 3;

export async function fetchMatchSummaries(params: {
  apiKey: string;
  puuid: string;
  region: string;
  matchIds: string[];
}): Promise<MatchSummary[]> {
  const summaries = await mapWithConcurrency(
    params.matchIds,
    MATCH_FETCH_CONCURRENCY,
    async (matchId) => {
      try {
        const matchData = await fetchMatchById(params.apiKey, matchId, params.region);
        return matchData ? mapMatchDto(matchId, matchData, params.puuid) : null;
      } catch (err) {
        console.error(`Erro ao buscar detalhes da partida ${matchId}:`, err);
        return null;
      } finally {
        await sleep(MATCH_REQUEST_DELAY_MS);
      }
    }
  );

  return summaries.filter((match): match is MatchSummary => match !== null);
}

export async function getMatchHistory(params: {
  apiKey: string;
  puuid: string;
  region: string;
}): Promise<MatchSummary[]> {
  const matchIds = await fetchMatchIds(params.apiKey, params.puuid, params.region);
  if (!matchIds.length) return [];

  return fetchMatchSummaries({ ...params, matchIds });
}
