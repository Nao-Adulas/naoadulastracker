import type { WeeklyPeriod, WeeklyResponse, WeeklyStat, WeeklyTop } from '@/types/weekly';
import { WEEK_MS, getSaoPauloWeekStart, toWeekKey } from '@/server/ranking/weeklyStats';
import { getSupabaseAdmin } from '@/server/supabase/admin';

const TABLE = 'weekly_stats';

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  return /relation .*does not exist|table .*does not exist|could not find the table/i.test(
    error.message || ''
  );
}

function topBy(stats: WeeklyStat[], key: 'games' | 'wins' | 'losses'): WeeklyTop {
  if (stats.length === 0) return { player: null, value: 0 };
  const value = Math.max(...stats.map((stat) => stat[key]));
  return { player: stats.find((stat) => stat[key] === value) ?? null, value };
}

async function loadPeriod(weekStartMs: number, isCurrent: boolean): Promise<WeeklyPeriod> {
  const supabase = getSupabaseAdmin();
  const weekStart = toWeekKey(weekStartMs);

  const { data, error } = await supabase
    .from(TABLE)
    .select('week_start, puuid, riot_id, games, wins, losses, is_partial')
    .eq('week_start', weekStart)
    .gt('games', 0)
    .order('games', { ascending: false })
    .order('wins', { ascending: false });

  if (error) {
    if (isMissingTable(error)) {
      return {
        weekStart,
        isCurrent,
        stats: [],
        topGames: { player: null, value: 0 },
        topWins: { player: null, value: 0 },
        topLosses: { player: null, value: 0 },
      };
    }
    throw new Error(error.message);
  }

  const stats: WeeklyStat[] = (data ?? []).map((row) => ({
    weekStart: row.week_start as string,
    puuid: row.puuid as string,
    riotId: (row.riot_id as string) || 'Invocador',
    games: Number(row.games) || 0,
    wins: Number(row.wins) || 0,
    losses: Number(row.losses) || 0,
    isPartial: Boolean(row.is_partial),
  }));

  return {
    weekStart,
    isCurrent,
    stats,
    topGames: topBy(stats, 'games'),
    topWins: topBy(stats, 'wins'),
    topLosses: topBy(stats, 'losses'),
  };
}

/** Lê a semana atual e a anterior já agregadas em `weekly_stats`. */
export async function getWeeklyStats(): Promise<WeeklyResponse> {
  const currentStart = getSaoPauloWeekStart(Date.now());
  const previousStart = currentStart - WEEK_MS;

  const [current, previous] = await Promise.all([
    loadPeriod(currentStart, true),
    loadPeriod(previousStart, false),
  ]);

  const empty = current.stats.length === 0 && previous.stats.length === 0;

  return { current, previous, source: empty ? 'empty' : 'cache' };
}
