import { DEFAULT_REGION } from '@/constants/region';
import { adminFetch } from '@/services/adminClient';
import type { MatchesResponse } from '@/types/match';

function matchesUrl(puuid: string, region: string): string {
  return `/api/matches?puuid=${encodeURIComponent(puuid)}&region=${encodeURIComponent(region)}`;
}

// Cache-first com TTL no servidor: devolve o cache ou sincroniza se estiver velho.
export async function fetchPlayerMatches(
  puuid: string,
  region = DEFAULT_REGION
): Promise<MatchesResponse> {
  const res = await fetch(matchesUrl(puuid, region));
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Não foi possível carregar o histórico de partidas');
  }
  return res.json();
}

// Força a busca na Riot, salva as partidas novas no Supabase e devolve o histórico.
export async function refreshPlayerMatches(
  puuid: string,
  region = DEFAULT_REGION
): Promise<MatchesResponse> {
  const res = await adminFetch(matchesUrl(puuid, region), { method: 'POST' });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error || 'Não foi possível atualizar o histórico');
  }
  return res.json();
}
