import { getSupabaseAdmin } from '@/server/supabase/admin';
import type { MatchSummary } from '@/types/match';

const TABLE = 'player_matches';
export const MATCHES_LIMIT = 10;

function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/** Quantidade máxima de partidas mantidas em cache por jogador. */
export const MAX_CACHED_MATCHES_PER_PLAYER = readPositiveInt(
  process.env.MATCH_CACHE_MAX_PER_PLAYER,
  50
);

export async function getCachedMatches(
  puuid: string,
  limit = MATCHES_LIMIT
): Promise<MatchSummary[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(TABLE)
    .select('data')
    .eq('puuid', puuid)
    .order('game_creation', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => row.data as MatchSummary);
}

export async function getCachedMatchIds(
  puuid: string,
  matchIds: string[]
): Promise<Set<string>> {
  if (!matchIds.length) return new Set();

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(TABLE)
    .select('match_id')
    .eq('puuid', puuid)
    .in('match_id', matchIds);

  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => row.match_id as string));
}

export async function saveMatches(puuid: string, matches: MatchSummary[]): Promise<void> {
  if (!matches.length) return;

  const supabase = getSupabaseAdmin();
  const rows = matches.map((match) => ({
    puuid,
    match_id: match.matchId,
    game_creation: match.gameCreation,
    data: match,
  }));

  const { error } = await supabase.from(TABLE).upsert(rows, { onConflict: 'puuid,match_id' });
  if (error) throw new Error(error.message);
}

/**
 * Remove as partidas mais antigas de um jogador, mantendo apenas as
 * `keep` mais recentes. Evita crescimento indefinido da tabela.
 */
export async function pruneMatches(
  puuid: string,
  keep = MAX_CACHED_MATCHES_PER_PLAYER
): Promise<number> {
  const supabase = getSupabaseAdmin();
  // Lote limitado para não gerar URLs gigantes no filtro `in`.
  const { data, error } = await supabase
    .from(TABLE)
    .select('match_id')
    .eq('puuid', puuid)
    .order('game_creation', { ascending: false })
    .range(keep, keep + 199);

  if (error) {
    console.error(`[matchCache] erro ao listar partidas antigas de ${puuid}:`, error.message);
    return 0;
  }

  const staleIds = (data ?? []).map((row) => row.match_id as string);
  if (!staleIds.length) return 0;

  const { error: deleteError } = await supabase
    .from(TABLE)
    .delete()
    .eq('puuid', puuid)
    .in('match_id', staleIds);

  if (deleteError) {
    console.error(`[matchCache] erro ao remover partidas antigas de ${puuid}:`, deleteError.message);
    return 0;
  }

  return staleIds.length;
}
