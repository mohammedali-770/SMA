/**
 * Keeps a customer signed in when a session refresh fails for a reason that is
 * not about their session.
 *
 * The access token lives one hour, so opening the app later exchanges the
 * stored refresh token for a new one. supabase-js DELETES the stored session
 * when that exchange fails with anything except a network error or a 5xx. A
 * 429, or an HTML page from a gateway in front of the project (seen live
 * 2026-12-31 on the sign-in endpoint), is therefore read as "the refresh token
 * is dead" and signs the customer out, though the token is still good.
 *
 * So a 4xx on `/auth/v1/token?grant_type=refresh_token` passes through only
 * when Auth itself refuses the token, which it says in JSON with an error code.
 * Anything else is handed on as a 503, which supabase-js treats as "try again"
 * and which leaves the session where it is. A real refusal (revoked, banned or
 * deleted account) still signs out.
 *
 * Every other request passes through untouched. Framework-free.
 */
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** Answers that mean "later", even when they come as JSON with a code. */
const LATER_STATUSES = new Set([408, 425, 429]);

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  return 'url' in input ? input.url : String(input);
}

export function isSessionRefresh(input: RequestInfo | URL): boolean {
  const url = urlOf(input);
  return url.includes('/auth/v1/token') && url.includes('grant_type=refresh_token');
}

/** True when the body is Auth's own refusal: JSON that carries an error code. */
export function isAuthRefusal(status: number, body: string): boolean {
  if (LATER_STATUSES.has(status)) return false;
  try {
    const data = JSON.parse(body) as Record<string, unknown> | null;
    return (
      !!data && [data.error_code, data.code, data.error].some((c) => typeof c === 'string' && c !== '')
    );
  } catch {
    return false;
  }
}

export function guardSessionRefresh(base: FetchLike): FetchLike {
  return async (input, init) => {
    const res = await base(input, init);
    if (!isSessionRefresh(input) || res.status < 400 || res.status >= 500) return res;
    const body = await res.text();
    const refused = isAuthRefusal(res.status, body);
    return new Response(refused ? body : '{"message":"session refresh unavailable"}', {
      status: refused ? res.status : 503,
      headers: res.headers,
    });
  };
}
