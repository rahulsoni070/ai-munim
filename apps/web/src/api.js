// Every request to the backend goes through this file.
//
// The access token lives in a variable, not in localStorage. A bad script could read
// localStorage. After a page reload we get a new token using the httpOnly cookie.
let accessToken = null;
let refreshing = null; // one shared refresh, even if five requests fail together
let onSessionEnd = () => {};

export const setAccessToken = (token) => { accessToken = token; };
export const setOnSessionEnd = (callback) => { onSessionEnd = callback; };

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Never wait forever. The AI gets more time, because it can need several steps.
const waitFor = (path) => (path.startsWith('/ai/') ? 120_000 : 40_000);

async function send(method, path, body) {
  try {
    return await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(waitFor(path)),
    });
  } catch (error) {
    if (error.name === 'TimeoutError') throw new ApiError(0, 'slow', 'This is taking too long. Reload to see what was saved, then try again.');
    throw new ApiError(0, 'offline', 'No connection. Check your internet and try again.');
  }
}

async function readReply(res) {
  const data = await res.json().catch(() => null);
  if (res.ok) return data;
  throw new ApiError(res.status, data?.error?.code, data?.error?.message ?? 'Something went wrong. Please try again.');
}

// Swap the cookie for a new access token.
export function refreshSession() {
  refreshing ??= send('POST', '/auth/refresh')
    .then(readReply)
    .then((data) => {
      accessToken = data.accessToken;
      return data.session;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

export async function request(method, path, body) {
  let res = await send(method, path, body);

  // Token too old? Refresh once, then try the same request again.
  if (res.status === 401 && !path.startsWith('/auth/')) {
    try {
      await refreshSession();
    } catch (error) {
      if (error.status === 401) onSessionEnd();
      throw error;
    }
    res = await send(method, path, body);
  }
  return readReply(res);
}

export const get = (path) => request('GET', path);
export const post = (path, body = {}) => request('POST', path, body);
export const patch = (path, body) => request('PATCH', path, body);
