import { DEFAULT_REGION } from '@/constants/region';
import { adminFetch } from '@/services/adminClient';
import type { MatchesResponse } from '@/types/match';

function matchesUrl(puuid: string, region: string, page: number): string {
  const params = new URLSearchParams({
    puuid,
    region,
    page: String(page),
  });
  return `/api/matches?${params.toString()}`;
}

// GET -> lê o histórico paginado salvo no Supabase.
export async function fetchPlayerMatches(
  puuid: string,
  region = DEFAULT_REGION,
  page = 1
): Promise<MatchesResponse> {
  const res = await fetch(matchesUrl(puuid, region, page));
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Não foi possível carregar o histórico de partidas');
  }
  return res.json();
}

// POST -> compara com a Riot, salva partidas novas e devolve a página 1.
export async function refreshPlayerMatches(
  puuid: string,
  region = DEFAULT_REGION
): Promise<MatchesResponse> {
  const res = await adminFetch(matchesUrl(puuid, region, 1), { method: 'POST' });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Não foi possível atualizar o histórico');
  }
  return res.json();
}
