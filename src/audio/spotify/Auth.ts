import { redirectUri, SCOPES, SIGN_IN_HINT, validClientId } from './config'

const AUTHORIZE = 'https://accounts.spotify.com/authorize'
const TOKEN = 'https://accounts.spotify.com/api/token'
const PENDING = 'invert-zero.spotify.pkce'
const SESSION = 'invert-zero.spotify.session'

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
interface Transaction {
  state: string
  verifier: string
  clientId: string
  redirect: string
  issuedAt: number
}
export interface Tokens {
  access: string
  refresh: string
  expiresAt: number
  clientId: string
}

function base64url(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
}

export function codeVerifier() {
  return base64url(crypto.getRandomValues(new Uint8Array(64)))
}

export async function challenge(verifier: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest))
}

export function callbackUrl(origin: string) {
  const redirect = redirectUri(origin)
  if (!redirect) throw new Error(SIGN_IN_HINT)
  return redirect
}

export async function authorization(store: Store, clientId: string, origin: string, now = Date.now(), signal?: AbortSignal) {
  if (!validClientId(clientId)) throw new Error('Enter the 32-character Client ID from your dashboard.')
  const redirect = callbackUrl(origin)
  const verifier = codeVerifier()
  const state = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const request = new URL(AUTHORIZE)
  request.search = new URLSearchParams({
    client_id: clientId.trim(), response_type: 'code', redirect_uri: redirect, state,
    scope: SCOPES.join(' '), code_challenge_method: 'S256', code_challenge: await challenge(verifier),
  }).toString()
  signal?.throwIfAborted()
  const transaction: Transaction = { state, verifier, clientId: clientId.trim(), redirect, issuedAt: now }
  try {
    store.setItem(PENDING, JSON.stringify(transaction))
    if (!store.getItem(PENDING)) throw new Error()
  } catch { throw new Error('Spotify sign-in needs session storage in this tab.') }
  return request.href
}

/** Consume even invalid callbacks. Never send a code until the original transaction matches. */
export function consumeCallback(store: Store, params: URLSearchParams, origin: string, now = Date.now()) {
  const raw = store.getItem(PENDING)
  store.removeItem(PENDING)
  let tx: Transaction | null = null
  try { tx = JSON.parse(raw ?? 'null') } catch { /* invalid session */ }
  const state = params.getAll('state')
  if (!tx || state.length !== 1 || !state[0] || state[0] !== tx.state ||
    typeof tx.clientId !== 'string' || !validClientId(tx.clientId) ||
    typeof tx.verifier !== 'string' || !/^[\w.~-]{43,128}$/.test(tx.verifier) || tx.redirect !== callbackUrl(origin) ||
    !Number.isFinite(tx.issuedAt) || tx.issuedAt > now || now - tx.issuedAt > 600_000) {
    throw new Error('Sign-in state is missing, invalid or expired. Please reconnect.')
  }
  if (params.has('error')) throw new Error('Spotify did not grant access. You can reconnect or use the embed.')
  const code = params.getAll('code')
  if (code.length !== 1 || !code[0].trim()) throw new Error('Missing or ambiguous authorization code. Please reconnect.')
  return new URLSearchParams({
    grant_type: 'authorization_code', client_id: tx.clientId, code: code[0],
    redirect_uri: tx.redirect, code_verifier: tx.verifier,
  })
}

export function tokenResponse(data: Record<string, unknown>, clientId: string, previous?: Tokens, now = Date.now()): Tokens {
  const refresh = data.refresh_token ?? previous?.refresh
  if (typeof data.access_token !== 'string' || !data.access_token ||
      typeof refresh !== 'string' || !refresh || typeof data.expires_in !== 'number' ||
      !Number.isFinite(data.expires_in) || data.expires_in <= 0 ||
      (previous && previous.clientId !== clientId))
    throw new Error('Invalid Spotify session. Please reconnect.')
  return { clientId, access: data.access_token, refresh, expiresAt: now + data.expires_in * 1000 }
}

export function sessionStore() {
  try { return window.sessionStorage } catch { return undefined }
}

export class SpotifyAuth {
  private tokens?: Tokens
  private renewing?: Promise<string>
  private requests = new AbortController()

  constructor(private store: Store | undefined = sessionStore()) {
    try {
      const session = JSON.parse(store?.getItem(SESSION) ?? 'null')
      if (session && typeof session.clientId === 'string' && validClientId(session.clientId) &&
        typeof session.access === 'string' && session.access && typeof session.refresh === 'string' &&
        session.refresh && Number.isFinite(session.expiresAt)) this.tokens = session
    } catch { /* stay signed out */ }
  }

  get clientId() { return this.tokens?.clientId }

  async signIn(clientId: string) {
    if (!this.store) throw new Error('Allow session storage or use the playlist embed.')
    return authorization(this.store, clientId, location.origin, Date.now(), this.requests.signal)
  }

  async callback(params: URLSearchParams) {
    if (!this.store) throw new Error('Please enable session storage for sign-in.')
    const body = consumeCallback(this.store, params, location.origin)
    await this.exchange(body)
  }

  private async exchange(body: URLSearchParams, previous?: Tokens) {
    const { signal } = this.requests
    const response = await fetch(TOKEN, {
      method: 'POST', body, cache: 'no-store', credentials: 'omit', redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
    })
    signal.throwIfAborted()
    if (!response.ok) {
      if (response.status === 400 || response.status === 401) this.disconnect()
      throw new Error('Spotify token request failed (' + response.status + '). Check the Client ID and redirect URI, then reconnect.')
    }
    const next = tokenResponse(await response.json(), body.get('client_id')!, previous)
    signal.throwIfAborted()
    this.tokens = next
    try { this.store?.setItem(SESSION, JSON.stringify(next)) } catch { /* use memory */ }
    return next.access
  }

  async access(rejectedToken?: string) {
    const t = this.tokens
    if (!t) throw new Error('Connect your Spotify Premium account first.')
    if (t.expiresAt > Date.now() + 60_000 && t.access !== rejectedToken) return t.access
    // SDK and API requests may cross the refresh boundary simultaneously.
    if (!this.renewing) {
      const body = new URLSearchParams({ grant_type: 'refresh_token', client_id: t.clientId, refresh_token: t.refresh })
      const refresh = this.exchange(body, t).finally(() => {
        if (this.renewing === refresh) this.renewing = undefined
      })
      this.renewing = refresh
    }
    return this.renewing
  }

  cancelPending() {
    this.requests.abort()
    this.requests = new AbortController()
    this.renewing = undefined
  }

  disconnect() {
    this.cancelPending()
    this.tokens = undefined
    try {
      this.store?.removeItem(SESSION)
      this.store?.removeItem(PENDING)
    } catch { /* blocked storage */ }
  }
}
