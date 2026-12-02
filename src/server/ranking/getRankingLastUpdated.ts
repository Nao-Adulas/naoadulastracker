import { getSupabaseAdmin } from '@/server/supabase/admin';
import { getSyncTime } from '@/server/supabase/syncState';

/**
 * Horário real da última sincronização do ranking.
 *
 * A fonte principal é a tabela `sync_state` (chave `ranking`), gravada apenas
 * quando uma sincronização altera pelo menos um jogador. Enquanto a migration
 * não for aplicada, usa `players.updated_at` como fallback — que também só
 * muda quando o ranking é gravado de fato. Nunca usa o horário da requisição.
 */
export async function getRankingLastUpdated(): Promise<Date | null> {
  const syncTime = await getSyncTime('ranking');
  if (syncTime) return syncTime;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('players')
    .select('updated_at')
    .not('updated_at', 'is', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[ranking] erro ao ler último updated_at:', error.message);
    return null;
  }

  if (!data?.updated_at) return null;

  const date = new Date(data.updated_at as string);
  return Number.isNaN(date.getTime()) ? null : date;
}
