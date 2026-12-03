import { sleep } from '@/server/http/sleep';
import { acquireRiotSlot } from '@/server/riot/rateLimiter';

const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_RETRY_DELAY_MS = 15_000;

export interface RiotResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
}

function retryDelayMs(res: Response, attempt: number): number {
  const retryAfter = res.headers.get('retry-after');
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS);
    }

    const date = Date.parse(retryAfter);
    if (!Number.isNaN(date)) {
      return Math.min(Math.max(date - Date.now(), 0), MAX_RETRY_DELAY_MS);
    }
  }

  return Math.min(500 * 2 ** attempt, 8_000);
}

function backoffMs(attempt: number): number {
  return Math.min(500 * 2 ** attempt, 8_000) + Math.floor(Math.random() * 250);
}

/**
 * GET na Riot com timeout, retry e backoff exponencial para 429 e 5xx.
 * Erros de rede também são tentados novamente. Retorna `ok: false` quando
 * todas as tentativas falham, sem lançar exceção.
 */
export async function riotGet<T>(
  url: string,
  apiKey: string,
  options: { retries?: number; timeoutMs?: number } = {}
): Promise<RiotResult<T>> {
  const retries = options.retries ?? DEFAULT_MAX_RETRIES;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let lastStatus = 0;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      await acquireRiotSlot();
      const res = await fetch(url, {
        headers: { 'X-Riot-Token': apiKey },
        signal: AbortSignal.timeout(timeoutMs),
      });

      lastStatus = res.status;

      if (res.status === 204) {
        return { ok: true, status: res.status, data: null };
      }

      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < retries) {
        await sleep(retryDelayMs(res, attempt) + Math.floor(Math.random() * 250));
        continue;
      }

      if (!res.ok) {
        return { ok: false, status: res.status, data: null };
      }

      return { ok: true, status: res.status, data: (await res.json()) as T };
    } catch (err) {
      if (attempt >= retries) {
        console.error(`[riot] falha ao chamar ${url}:`, err);
        return { ok: false, status: lastStatus, data: null };
      }
      await sleep(backoffMs(attempt));
    }
  }

  return { ok: false, status: lastStatus, data: null };
}

export function regionalUrl(region: string, path: string): string {
  return `https://${region}.api.riotgames.com${path}`;
}

export function platformUrl(platform: string, path: string): string {
  return `https://${platform}.api.riotgames.com${path}`;
}
