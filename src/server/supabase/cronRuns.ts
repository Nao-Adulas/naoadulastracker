import { getSupabaseAdmin } from '@/server/supabase/admin';

const TABLE = 'cron_runs';
let warned = false;

export type CronRunStatus = 'success' | 'partial' | 'error';

export interface CronRunHandle {
  id: number | string | null;
  job: string;
  startedAt: number;
}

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
    '[cronRuns] tabela "cron_runs" ausente. Rode a migration 20261203000000_cron_jobs para registrar o heartbeat dos jobs.'
  );
  warned = true;
}

/**
 * Abre uma execução de cron. Se a tabela ainda não existir, devolve um handle
 * sem id e o job continua funcionando normalmente (sem heartbeat).
 */
export async function startCronRun(job: string): Promise<CronRunHandle> {
  const startedAt = Date.now();
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from(TABLE)
    .insert({ job, status: 'running' })
    .select('id')
    .maybeSingle();

  if (error) {
    if (isMissingTable(error)) warnMissingTable();
    else console.error(`[cronRuns] erro ao abrir "${job}":`, error.message);
    return { id: null, job, startedAt };
  }

  return { id: (data?.id as number | string | undefined) ?? null, job, startedAt };
}

/** Fecha a execução com status, mensagem curta e resumo em JSON. */
export async function finishCronRun(
  run: CronRunHandle,
  status: CronRunStatus,
  message?: string,
  stats?: unknown
): Promise<void> {
  if (run.id === null) return;

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from(TABLE)
    .update({
      status,
      message: message ? message.slice(0, 2_000) : null,
      finished_at: new Date().toISOString(),
      duration_ms: Date.now() - run.startedAt,
      stats: stats ?? null,
    })
    .eq('id', run.id);

  if (error && !isMissingTable(error)) {
    console.error(`[cronRuns] erro ao fechar "${run.job}":`, error.message);
  }
}
