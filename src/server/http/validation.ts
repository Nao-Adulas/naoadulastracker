export const REGIONS = ['americas', 'asia', 'europe', 'sea'] as const;
export type Region = (typeof REGIONS)[number];

export const PLATFORMS = [
  'br1',
  'na1',
  'euw1',
  'eun1',
  'kr',
  'jp1',
  'la1',
  'la2',
  'oc1',
  'tr1',
  'ru',
  'ph2',
  'sg2',
  'th2',
  'tw2',
  'vn2',
] as const;
export type Platform = (typeof PLATFORMS)[number];

export function normalizeRegion(value: unknown): Region | null {
  const normalized = String(value ?? '').trim().toLowerCase();
  return (REGIONS as readonly string[]).includes(normalized) ? (normalized as Region) : null;
}

export function normalizePlatform(value: unknown): Platform | null {
  const normalized = String(value ?? '').trim().toLowerCase();
  return (PLATFORMS as readonly string[]).includes(normalized)
    ? (normalized as Platform)
    : null;
}

/**
 * PUUIDs da Riot são strings longas em base64url (em geral ~78 caracteres).
 * Validamos tamanho e alfabeto para evitar repassar qualquer coisa à API.
 */
export function normalizePuuid(value: unknown): string | null {
  const normalized = String(value ?? '').trim();
  if (normalized.length < 20 || normalized.length > 100) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(normalized)) return null;
  return normalized;
}

export function normalizeRiotIdPart(value: unknown, maxLength = 64): string | null {
  const normalized = String(value ?? '').trim();
  if (!normalized || normalized.length > maxLength) return null;
  if (/[\r\n\t]/.test(normalized)) return null;
  return normalized;
}

/** Páginas são 1-indexadas e limitadas para não permitir ranges absurdos. */
export function normalizePage(value: unknown, fallback = 1, max = 1000): number {
  const parsed = Number(value ?? fallback);
  if (!Number.isFinite(parsed)) return fallback;
  const page = Math.floor(parsed);
  return page >= 1 && page <= max ? page : fallback;
}
