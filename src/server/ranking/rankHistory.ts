import { getSupabaseAdmin } from '@/server/supabase/admin';

const TABLE = 'player_rank_history';
let warned = false;

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  return /relation .*does not exist|table .*does not exist|could not find the table/i.test(
    error.message || ''
  );
}

function warnMissingTable(): void {
  if (warned) return;
  console.warn(
    '[rankHistory] tabela "player_rank_history" ausente. Rode a migration 20261203000000_cron_jobs para habilitar o histórico de PDL.'
  );
  warned = true;
}

export interface RankSnapshot {
  puuid: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
}

/**
 * Guarda um snapshot de elo/PDL para a variação semanal da v2.
 *
 * Evita duplicar linhas quando nada mudou: o último snapshot ainda representa
 * o PDL atual. Assim o histórico cresce só quando há mudança real.
 */
export async function snapshotPlayerRank(snapshot: RankSnapshot): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: last, error: readError } = await supabase
    .from(TABLE)
    .select('tier, rank, league_points')
    .eq('puuid', snapshot.puuid)
    .order('captured_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (readError) {
    if (isMissingTable(readError)) {
      warnMissingTable();
      return;
    }
    console.error('[rankHistory] erro ao ler último snapshot:', readError.message);
    return;
  }

  if (
    last &&
    last.tier === snapshot.tier &&
    last.rank === snapshot.rank &&
    Number(last.league_points) === snapshot.leaguePoints
  ) {
    return;
  }

  const { error } = await supabase.from(TABLE).insert({
    puuid: snapshot.puuid,
    tier: snapshot.tier,
    rank: snapshot.rank,
    league_points: snapshot.leaguePoints,
    wins: snapshot.wins,
    losses: snapshot.losses,
  });

  if (error && !isMissingTable(error)) {
    console.error('[rankHistory] erro ao gravar snapshot:', error.message);
  }
}
