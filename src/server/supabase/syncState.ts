import { getSupabaseAdmin } from '@/server/supabase/admin';

const TABLE = 'sync_state';
let missingTableWarned = false;

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  return /does not exist|could not find the table/i.test(error.message || '');
}

function warnMissingTable(): void {
  if (missingTableWarned) return;
  console.warn(
    '[syncState] tabela "sync_state" ausente. Rode a migration em supabase/migrations para habilitar TTL de cache e horário dedicado de sincronização do ranking.'
  );
  missingTableWarned = true;
}

/**
 * Lê o horário da última sincronização de uma chave. Se a tabela ainda não
 * existir, devolve `null` e o chamador deve assumir que o dado está velho.
 */
export async function getSyncTime(key: string): Promise<Date | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from(TABLE)
    .select('synced_at')
    .eq('key', key)
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) {
      warnMissingTable();
      return null;
    }
    console.error(`[syncState] erro ao ler "${key}":`, error.message);
    return null;
  }

  if (!data?.synced_at) return null;

  const date = new Date(data.synced_at as string);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function markSync(key: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from(TABLE)
    .upsert({ key, synced_at: new Date().toISOString() }, { onConflict: 'key' });

  if (!error) return;

  if (isMissingTable(error)) {
    warnMissingTable();
    return;
  }

  console.error(`[syncState] erro ao gravar "${key}":`, error.message);
}
