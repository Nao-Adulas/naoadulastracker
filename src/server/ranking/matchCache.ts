import {
  MATCH_CACHE_MAX_PER_PLAYER,
  MATCH_PAGE_SIZE,
} from '@/constants/matches';
import { getSupabaseAdmin } from '@/server/supabase/admin';
import type { MatchSummary } from '@/types/match';

const TABLE = 'player_matches';

function isMissingColumnError(
  error: { code?: string; message?: string },
  columns: string[]
): boolean {
  if (error.code === 'PGRST204' || error.code === '42703') return true;
  const message = error.message || '';
  return columns.some((column) => message.includes(column));
}

export interface CachedMatchPage {
  matches: MatchSummary[];
  page: number;
  totalPages: number;
  total: number;
}

/** Busca uma página já salva no Supabase, ordenada por data (mais nova primeiro). */
export async function getCachedMatchesPage(
  puuid: string,
  page = 1,
  limit = MATCH_PAGE_SIZE
): Promise<CachedMatchPage> {
  const supabase = getSupabaseAdmin();
  const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  const safeLimit = Number.isFinite(limit) && limit >= 1 ? Math.min(50, Math.floor(limit)) : MATCH_PAGE_SIZE;
  const from = (safePage - 1) * safeLimit;
  const to = from + safeLimit - 1;

  const { data, error, count } = await supabase
    .from(TABLE)
    .select('data', { count: 'exact' })
    .eq('puuid', puuid)
    .order('game_creation', { ascending: false })
    .order('match_id', { ascending: false })
    .range(from, to);

  if (error) throw new Error(error.message);

  const total = count ?? 0;
  return {
    matches: (data ?? []).map((row) => row.data as MatchSummary),
    page: safePage,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    total,
  };
}

/** Usado apenas como fallback quando a Riot falha. */
export async function getCachedMatches(
  puuid: string,
  limit = MATCH_PAGE_SIZE
): Promise<MatchSummary[]> {
  const page = await getCachedMatchesPage(puuid, 1, limit);
  return page.matches;
}

export async function getAllCachedMatchIds(puuid: string): Promise<Set<string>> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(TABLE)
    .select('match_id')
    .eq('puuid', puuid)
    .order('game_creation', { ascending: false })
    .order('match_id', { ascending: false })
    .limit(MATCH_CACHE_MAX_PER_PLAYER);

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
    player_win: match.playerWin,
    queue_id: match.queueId ?? null,
    game_duration: match.gameDuration,
    data: match,
  }));

  let { error } = await supabase.from(TABLE).upsert(rows, { onConflict: 'puuid,match_id' });

  // Compatibilidade com o banco antes da migration que adiciona as colunas
  // derivadas: refaz o upsert apenas com o JSON.
  if (error && isMissingColumnError(error, ['player_win', 'queue_id', 'game_duration'])) {
    const legacyRows = matches.map((match) => ({
      puuid,
      match_id: match.matchId,
      game_creation: match.gameCreation,
      data: match,
    }));
    ({ error } = await supabase.from(TABLE).upsert(legacyRows, { onConflict: 'puuid,match_id' }));
  }

  if (error) throw new Error(error.message);
}

/**
 * Mantém no máximo `keep` partidas por jogador. O padrão é 1000, o limite
 * histórico da própria Riot; na prática não remove nada até esse número.
 */
export async function pruneMatches(
  puuid: string,
  keep = MATCH_CACHE_MAX_PER_PLAYER
): Promise<number> {
  const supabase = getSupabaseAdmin();
  // Lote limitado para não gerar URLs gigantes no filtro `in`.
  const { data, error } = await supabase
    .from(TABLE)
    .select('match_id')
    .eq('puuid', puuid)
    .order('game_creation', { ascending: false })
    .order('match_id', { ascending: false })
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
