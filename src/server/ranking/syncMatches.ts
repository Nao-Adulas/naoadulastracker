import {
  MATCH_CACHE_MAX_PER_PLAYER,
  MATCH_SYNC_MAX_DETAILS_PER_CLICK,
  MATCH_SYNC_MAX_PAGES_PER_CLICK,
  MATCH_SYNC_OVERLAP_SECONDS,
  MATCH_SYNC_PAGE_SIZE,
  MATCH_SYNC_PLAYER_BUDGET_MS,
  SOLO_DUO_QUEUE_ID,
} from '@/constants/matches';
import { fetchMatchSummaries } from '@/server/ranking/getMatchHistory';
import {
  getAllCachedMatchIds,
  getCachedMatchesPage,
  pruneMatches,
  saveMatches,
} from '@/server/ranking/matchCache';
import type { CachedMatchPage } from '@/server/ranking/matchCache';
import { fetchMatchIds } from '@/server/riot/matches';
import {
  getSyncTime,
  getSyncValue,
  markSync,
  setSyncValue,
} from '@/server/supabase/syncState';

function cacheTtlMs(): number {
  const seconds = Number(process.env.MATCH_CACHE_TTL_SECONDS);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : 300) * 1000;
}

export function matchSyncKey(puuid: string): string {
  return `matches:${puuid}`;
}

/**
 * Marca que ainda há partidas antigas descobertas mas não baixadas. Guarda o
 * limite inferior original da busca para a próxima execução continuar de onde
 * parou, mesmo que a janela de 48h já tenha passado.
 */
function matchBacklogKey(puuid: string): string {
  return `matches:backlog:${puuid}`;
}

export interface MatchesPageResult extends CachedMatchPage {
  source: 'cache' | 'riot';
  syncedAt: Date | null;
}

export interface SyncPlayerMatchesResult extends CachedMatchPage {
  fetchedCount: number;
  discoveredCount: number;
  cacheWasEmpty: boolean;
  /** A descoberta parou por tempo/teto e ainda há partidas antigas a varrer. */
  truncated: boolean;
}

interface Discovery {
  missingIds: string[];
  cacheWasEmpty: boolean;
  /** Limite inferior usado na descoberta (epoch segundos) ou null. */
  startTime: number | null;
  /** true quando a varredura de IDs não chegou ao fim (teto ou deadline). */
  truncated: boolean;
}

/**
 * Descobre partidas Solo/Duo novas.
 *
 * Estratégia principal: buscar os IDs desde a última sincronização menos a
 * janela de sobreposição (48h). Isso pega partidas atrasadas, cura buracos de
 * detalhes que falharam e não precisa varrer o histórico inteiro.
 *
 * Fallback: sem `sync_state` (cache antigo), mantém o comportamento legado de
 * descer até a primeira partida já conhecida.
 *
 * Primeira carga (cache vazio): baixa só a primeira página; o restante fica
 * para a rotina de carga inicial completa.
 */
async function discoverNewMatchIds(params: {
  apiKey: string;
  puuid: string;
  region: string;
  lastSync: Date | null;
  backlogStartTime: number | null;
  /** Epoch ms; a descoberta para ao atingir esse instante. */
  deadline?: number;
}): Promise<Discovery> {
  const cachedIds = await getAllCachedMatchIds(params.puuid);
  const cacheWasEmpty = cachedIds.size === 0;
  const collected: string[] = [];
  let complete = false;

  const startTime =
    !cacheWasEmpty && params.backlogStartTime !== null
      ? params.backlogStartTime
      : params.lastSync
        ? Math.max(
            0,
            Math.floor(params.lastSync.getTime() / 1000) - MATCH_SYNC_OVERLAP_SECONDS
          )
        : null;

  for (let page = 0; page < MATCH_SYNC_MAX_PAGES_PER_CLICK; page += 1) {
    if (params.deadline && Date.now() >= params.deadline) break;

    const ids = await fetchMatchIds(params.apiKey, params.puuid, params.region, {
      count: MATCH_SYNC_PAGE_SIZE,
      start: page * MATCH_SYNC_PAGE_SIZE,
      queue: SOLO_DUO_QUEUE_ID,
      startTime: startTime ?? undefined,
    });

    if (!ids.length) {
      complete = true;
      break;
    }

    for (const id of ids) {
      if (!cachedIds.has(id)) collected.push(id);
    }

    // Primeira carga: não varre 1000 partidas de uma vez.
    if (cacheWasEmpty) {
      complete = true;
      break;
    }

    // Sem `startTime`: comportamento legado.
    if (startTime === null && ids.some((id) => cachedIds.has(id))) {
      complete = true;
      break;
    }

    if (ids.length < MATCH_SYNC_PAGE_SIZE) {
      complete = true;
      break;
    }
  }

  return {
    missingIds: Array.from(new Set(collected)),
    cacheWasEmpty,
    startTime: cacheWasEmpty ? null : startTime,
    truncated: !complete,
  };
}

/**
 * Escolhe quais detalhes baixar respeitando o teto por clique.
 *
 * Num buraco maior que o teto, salvamos primeiro as partidas mais antigas que
 * faltam, encostadas no histórico já salvo. Os próximos cliques preenchem o
 * restante sem deixar lacunas permanentes.
 */
function pickMatchesToFetch(discovery: Discovery): string[] {
  const { missingIds, cacheWasEmpty } = discovery;
  if (!missingIds.length) return [];

  if (cacheWasEmpty) {
    return missingIds.slice(0, MATCH_SYNC_MAX_DETAILS_PER_CLICK);
  }

  if (missingIds.length <= MATCH_SYNC_MAX_DETAILS_PER_CLICK) {
    return missingIds;
  }

  return missingIds.slice(-MATCH_SYNC_MAX_DETAILS_PER_CLICK);
}

/** Atualiza o histórico e devolve a primeira página já salva no Supabase. */
export async function syncPlayerMatches(params: {
  apiKey: string;
  puuid: string;
  region: string;
  /** Epoch ms; limita o tempo total desta sincronização. */
  deadline?: number;
}): Promise<SyncPlayerMatchesResult> {
  const startedAt = Date.now();
  const perPlayerDeadline = startedAt + MATCH_SYNC_PLAYER_BUDGET_MS;
  const deadline = params.deadline
    ? Math.min(params.deadline, perPlayerDeadline)
    : perPlayerDeadline;

  const key = matchSyncKey(params.puuid);
  const lastSync = await getSyncTime(key);

  const backlogRaw = await getSyncValue(matchBacklogKey(params.puuid));
  const parsedBacklog = backlogRaw ? Number(backlogRaw) : null;
  const backlogStartTime =
    parsedBacklog !== null && Number.isFinite(parsedBacklog) ? parsedBacklog : null;

  const discovery = await discoverNewMatchIds({
    ...params,
    lastSync,
    backlogStartTime,
    deadline,
  });
  const toFetch = pickMatchesToFetch(discovery);

  let fetchedCount = 0;
  if (toFetch.length) {
    const fresh = await fetchMatchSummaries({
      apiKey: params.apiKey,
      puuid: params.puuid,
      region: params.region,
      matchIds: toFetch,
      deadline,
    });

    fetchedCount = fresh.length;
    if (fresh.length) {
      await saveMatches(params.puuid, fresh);
    }
  }

  // Se o teto por clique, o deadline ou uma falha de detalhe não deu conta de
  // tudo, mantém o limite original para a próxima execução continuar o backlog.
  if (!discovery.cacheWasEmpty && discovery.startTime !== null) {
    if (discovery.truncated || discovery.missingIds.length > fetchedCount) {
      await setSyncValue(matchBacklogKey(params.puuid), String(discovery.startTime));
    } else {
      await setSyncValue(matchBacklogKey(params.puuid), null);
    }
  }

  await pruneMatches(params.puuid, MATCH_CACHE_MAX_PER_PLAYER);
  await markSync(key);

  return {
    ...(await getCachedMatchesPage(params.puuid, 1)),
    fetchedCount,
    discoveredCount: discovery.missingIds.length,
    cacheWasEmpty: discovery.cacheWasEmpty,
    truncated: discovery.truncated,
  };
}

/**
 * Leitura paginada do histórico.
 *
 * - Página 1 com cache fresco: devolve do Supabase.
 * - Página 1 sem sincronização registrada ou com cache velho: sincroniza e
 *   devolve a primeira página.
 * - Demais páginas: apenas leem o Supabase; a carga inicial completa das 1000
 *   partidas será feita por uma rotina separada.
 */
export async function getMatchesForPlayer(params: {
  apiKey: string;
  puuid: string;
  region: string;
  page: number;
  force?: boolean;
}): Promise<MatchesPageResult> {
  const key = matchSyncKey(params.puuid);

  if (params.force) {
    const page = await syncPlayerMatches(params);
    const syncedAt = await getSyncTime(key);
    return { ...page, source: 'riot', syncedAt };
  }

  const cached = await getCachedMatchesPage(params.puuid, params.page);
  const lastSync = await getSyncTime(key);

  if (params.page === 1) {
    const age = lastSync ? Date.now() - lastSync.getTime() : Number.POSITIVE_INFINITY;

    if (age >= cacheTtlMs()) {
      const page = await syncPlayerMatches(params);
      const syncedAt = await getSyncTime(key);
      return { ...page, source: 'riot', syncedAt };
    }

    return { ...cached, source: 'cache', syncedAt: lastSync };
  }

  return {
    ...cached,
    source: 'cache',
    syncedAt: lastSync,
  };
}
