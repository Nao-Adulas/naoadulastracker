const STORAGE_KEY = 'naoadulas.admin.secret';

export function getAdminSecret(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAdminSecret(secret: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, secret);
  } catch {
    // sessionStorage indisponível (modo privado); ignora.
  }
}

export function clearAdminSecret(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignora.
  }
}

function withAuth(init: RequestInit): RequestInit {
  const secret = getAdminSecret();
  if (!secret) return init;

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${secret}`);
  return { ...init, headers };
}

/**
 * fetch para rotas administrativas. Se o servidor responder 401 e houver um
 * ADMIN_API_SECRET configurado, pede a senha uma vez e repete a requisição.
 */
export async function adminFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const first = await fetch(input, withAuth(init));
  if (first.status !== 401 || typeof window === 'undefined') return first;

  const entered = window.prompt('Senha de administrador:');
  if (!entered || !entered.trim()) return first;

  setAdminSecret(entered.trim());
  return fetch(input, withAuth(init));
}
