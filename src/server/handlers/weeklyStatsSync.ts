import type { NextApiResponse } from 'next';
import { recomputeWeeklyForPlayers } from '@/server/ranking/weeklyStats';
import { getSupabaseAdmin } from '@/server/supabase/admin';
import { finishCronRun, startCronRun } from '@/server/supabase/cronRuns';

interface PlayerRow {
  puuid: string;
  riot_id: string | null;
  game_name: string;
  tag_line: string;
}

/**
 * Cron semanal (domingo 00:01 em America/Sao_Paulo).
 *
 * Não chama a Riot: só recalcula a semana atual e a anterior a partir do
 * histórico já salvo. É barato e pode rodar mesmo se o sync noturno falhar.
 */
export async function runWeeklyStatsSync(res: NextApiResponse): Promise<void> {
  const run = await startCronRun('weekly-stats');

  try {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('players')
      .select('puuid, riot_id, game_name, tag_line');

    if (error) throw new Error(error.message);

    const players = ((data ?? []) as PlayerRow[]).map((player) => ({
      puuid: player.puuid,
      riotId: player.riot_id || `${player.game_name}#${player.tag_line}`,
    }));

    const summary = await recomputeWeeklyForPlayers(players);
    const message = `Weekly stats recalculadas: ${summary.rows} linha(s) (${summary.previousWeek} e ${summary.currentWeek}).`;

    await finishCronRun(run, 'success', message, summary);

    return res.status(200).json({ success: true, message, ...summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao recalcular weekly stats';
    console.error('Erro no cron de weekly stats:', err);
    await finishCronRun(run, 'error', message);
    return res.status(500).json({ error: message });
  }
}
