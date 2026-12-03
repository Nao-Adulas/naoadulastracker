import {
  MIN_GAME_DURATION_SECONDS,
  SOLO_DUO_QUEUE_ID,
} from '@/constants/matches';
import { getSupabaseAdmin } from '@/server/supabase/admin';

const MATCHES_TABLE = 'player_matches';
const WEEKLY_TABLE = 'weekly_stats';

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// America/Sao_Paulo é UTC-3 e o Brasil não usa mais horário de verão.
const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;

let warnedMissingWeekly = false;
let warnedMissingColumns = false;

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  return /relation .*does not exist|table .*does not exist|could not find the table/i.test(
    error.message || ''
  );
}

function isMissingColumnError(
  error: { code?: string; message?: string } | null,
  columns: string[]
): boolean {
  if (!error) return false;
  if (error.code === 'PGRST204' || error.code === '42703') return true;
  const message = error.message || '';
  return columns.some((column) => message.includes(column));
}

function warnMissingWeeklyTable(): void {
  if (warnedMissingWeekly) return;
  console.warn(
    '[weeklyStats] tabela "weekly_stats" ausente. Rode a migration 20261203000000_cron_jobs para habilitar o agregado semanal.'
  );
  warnedMissingWeekly = true;
}

function warnMissingColumns(): void {
  if (warnedMissingColumns) return;
  console.warn(
    '[weeklyStats] colunas derivadas de player_matches ausentes; usando o JSON. Rode a migration 20261203000000_cron_jobs para acelerar a agregação.'
  );
  warnedMissingColumns = true;
}

/**
 * Início da semana (domingo 00:00 em America/Sao_Paulo) que contém o instante.
 * Devolve epoch em milissegundos.
 */
export function getSaoPauloWeekStart(epochMs: number): number {
  const local = new Date(epochMs - BRT_OFFSET_MS);
  const dayStartLocal = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate()
  );
  const daysSinceSunday = local.getUTCDay();
  return dayStartLocal - daysSinceSunday * 24 * 60 * 60 * 1000 + BRT_OFFSET_MS;
}

/** Data `YYYY-MM-DD` da semana em America/Sao_Paulo. */
export function toWeekKey(epochMs: number): string {
  return new Date(epochMs - BRT_OFFSET_MS).toISOString().slice(0, 10);
}

export interface WeeklyPlayerInput {
  puuid: string;
  riotId: string | null;
}

interface WeekMatchRow {
  player_win: boolean | null;
  game_duration: number | null;
  queue_id: number | null;
}

async function loadWeekMatches(puuid: string, weekStartMs: number): Promise<WeekMatchRow[]> {
  const supabase = getSupabaseAdmin();
  const endMs = weekStartMs + WEEK_MS;

  const primary = await supabase
    .from(MATCHES_TABLE)
    .select('player_win, game_duration, queue_id')
    .eq('puuid', puuid)
    .gte('game_creation', weekStartMs)
    .lt('game_creation', endMs);

  if (!primary.error) {
    const rows = (primary.data ?? []) as WeekMatchRow[];
    const complete = rows.every(
      (row) =>
        typeof row.player_win === 'boolean' &&
        typeof row.game_duration === 'number' &&
        typeof row.queue_id === 'number'
    );
    if (complete) return rows;
    warnMissingColumns();
  } else if (
    !isMissingColumnError(primary.error, ['player_win', 'game_duration', 'queue_id'])
  ) {
    throw new Error(primary.error.message);
  } else {
    warnMissingColumns();
  }

  const fallback = await supabase
    .from(MATCHES_TABLE)
    .select('data')
    .eq('puuid', puuid)
    .gte('game_creation', weekStartMs)
    .lt('game_creation', endMs);

  if (fallback.error) throw new Error(fallback.error.message);

  return (fallback.data ?? []).map((row) => {
    const data = (row as { data?: Record<string, unknown> }).data ?? {};
    return {
      player_win: typeof data.playerWin === 'boolean' ? data.playerWin : null,
      game_duration:
        typeof data.gameDuration === 'number' ? data.gameDuration : null,
      queue_id: typeof data.queueId === 'number' ? data.queueId : null,
    };
  });
}

/**
 * Recalcula uma semana de um jogador a partir de `player_matches`.
 *
 * Recalcular (em vez de incrementar a cada partida) é essencial: o sync tem
 * sobreposição de 48h e pode reprocessar a mesma partida. O upsert por
 * `(week_start, puuid)` mantém o resultado idempotente.
 */
export async function recomputeWeeklyStat(params: {
  puuid: string;
  riotId: string | null;
  weekStartMs: number;
  isPartial: boolean;
}): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const rows = await loadWeekMatches(params.puuid, params.weekStartMs);

  const ranked = rows.filter(
    (row) => (row.queue_id ?? SOLO_DUO_QUEUE_ID) === SOLO_DUO_QUEUE_ID
  );

  // Remakes/partidas muito curtas não contam, e linhas sem resultado (JSON
  // antigo incompleto) também ficam de fora para não virar derrota falsa.
  const played = ranked.filter(
    (row) =>
      typeof row.player_win === 'boolean' &&
      (row.game_duration ?? 0) >= MIN_GAME_DURATION_SECONDS
  );

  const games = played.length;
  const wins = played.filter((row) => row.player_win === true).length;
  const losses = games - wins;

  const { error } = await supabase.from(WEEKLY_TABLE).upsert(
    {
      week_start: toWeekKey(params.weekStartMs),
      puuid: params.puuid,
      riot_id: params.riotId,
      games,
      wins,
      losses,
      is_partial: params.isPartial,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'week_start,puuid' }
  );

  if (error) {
    if (isMissingTable(error)) {
      warnMissingWeeklyTable();
      return false;
    }
    throw new Error(error.message);
  }

  return true;
}

/**
 * Recalcula a semana atual e a anterior de todos os jogadores informados.
 * A anterior é recalculada para fechar a semana mesmo com partidas atrasadas.
 */
export async function recomputeWeeklyForPlayers(
  players: WeeklyPlayerInput[],
  options: { partialPuuids?: Set<string>; now?: number } = {}
): Promise<{ currentWeek: string; previousWeek: string; rows: number }> {
  const currentStart = getSaoPauloWeekStart(options.now ?? Date.now());
  const previousStart = currentStart - WEEK_MS;
  const partial = options.partialPuuids ?? new Set<string>();

  let rows = 0;

  for (const player of players) {
    for (const start of [currentStart, previousStart]) {
      const ok = await recomputeWeeklyStat({
        puuid: player.puuid,
        riotId: player.riotId,
        weekStartMs: start,
        isPartial: partial.has(player.puuid),
      });
      if (ok) rows += 1;
    }
  }

  return {
    currentWeek: toWeekKey(currentStart),
    previousWeek: toWeekKey(previousStart),
    rows,
  };
}
