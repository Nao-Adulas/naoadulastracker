import { regionalUrl, riotGet } from '@/server/riot/client';

export interface FetchMatchIdsOptions {
  count?: number;
  start?: number;
  /** Epoch em segundos, limite inferior (partidas criadas a partir daqui). */
  startTime?: number;
  /** Epoch em segundos, usado para buscar partidas mais antigas. */
  endTime?: number;
  /** Fila da Riot. 420 = Ranqueada Solo/Duo. */
  queue?: number;
}

export async function fetchMatchIds(
  apiKey: string,
  puuid: string,
  region: string,
  options: FetchMatchIdsOptions = {}
): Promise<string[]> {
  const params = new URLSearchParams();
  params.set('count', String(options.count ?? 10));

  if (options.start && options.start > 0) {
    params.set('start', String(Math.floor(options.start)));
  }

  if (options.startTime && options.startTime > 0) {
    params.set('startTime', String(Math.floor(options.startTime)));
  }

  if (options.endTime && options.endTime > 0) {
    params.set('endTime', String(Math.floor(options.endTime)));
  }

  if (options.queue && options.queue > 0) {
    params.set('queue', String(Math.floor(options.queue)));
  }

  const url = regionalUrl(
    region,
    `/lol/match/v5/matches/by-puuid/${puuid}/ids?${params.toString()}`
  );
  const { ok, status, data } = await riotGet<string[]>(url, apiKey);
  if (!ok || !data) {
    throw new Error(`Erro ao buscar IDs de partidas (${status})`);
  }
  return data;
}

export async function fetchMatchById(
  apiKey: string,
  matchId: string,
  region: string
): Promise<any | null> {
  const url = regionalUrl(region, `/lol/match/v5/matches/${matchId}`);
  const { ok, data } = await riotGet<any>(url, apiKey);
  return ok ? data : null;
}
