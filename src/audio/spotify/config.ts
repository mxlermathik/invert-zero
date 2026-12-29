// Vite exposes this optional value in the browser. Never put a secret in VITE_*.
export const DEFAULT_CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID?.trim() ?? ''
export const CALLBACK_PATH = '/callback'
export const DEV_REDIRECT = 'http://127.0.0.1:5173' + CALLBACK_PATH
export const SIGN_IN_HINT = 'For sign-in, open the player on 127.0.0.1, [::1] or an HTTPS domain.'
export const CLIENT_KEY = 'invert-zero.spotify.client'
export const DEVICE_NAME = 'INVERT // ZERO Radio'
export const SCOPES = [
  'streaming', 'user-read-email', 'user-read-private', 'user-read-playback-state',
  'user-modify-playback-state', 'playlist-read-private', 'playlist-read-collaborative',
] as const

// The game may display this public URI. PKCE and session storage stay in the player.
export function redirectUri(origin: string) {
  if (origin === 'null') return null
  const url = new URL(origin)
  if (url.hostname === 'localhost') return null
  const loopback = url.hostname === '127.0.0.1' || url.hostname === '[::1]'
  if (url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) return url.origin + CALLBACK_PATH
  return null
}

export function validClientId(value: string) {
  return /^[a-f0-9]{32}$/i.test(value.trim())
}

export function readClientId() {
  try {
    const id = localStorage.getItem(CLIENT_KEY)
    if (id && validClientId(id)) return id.trim()
  } catch { /* use the build-time value */ }
  return DEFAULT_CLIENT_ID
}

export function saveClientId(raw: string) {
  const id = raw.trim()
  const valid = validClientId(id)
  if (id && !valid) return false
  try {
    if (!id || id === DEFAULT_CLIENT_ID) localStorage.removeItem(CLIENT_KEY)
    else localStorage.setItem(CLIENT_KEY, id)
  } catch { /* The active tab can still use the chosen ID. */ }
  return valid
}
