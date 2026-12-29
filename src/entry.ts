import { BUILD, observeErrors, reportError } from './core/Diagnostics'
import { Lifetime } from './core/Lifetime'
import './ui/style.css'
import './ui/radio.css'
import './ui/breach.css'
import { CALLBACK_PATH } from './audio/spotify/config'

// The server rewrites /callback internally. Keep the player on the same origin
// and pass the query in a transient fragment before loading Three.js or WebGL.
const query = new URLSearchParams(location.search)
if (location.pathname === CALLBACK_PATH || query.has('code') || (query.has('state') && query.has('error'))) {
  history.replaceState(null, '', CALLBACK_PATH)
  location.replace('/spotify.html#oauth=' + encodeURIComponent(query.toString()))
} else {
  const life = new Lifetime()
  observeErrors(life.signal)
  const fail = (error: unknown, area = 'frame') => {
    reportError(area, error)
    life.dispose()
    const message = document.getElementById('error')
    if (!message) return
    const detail = area === 'launch' ? 'Could not start. Check WebGL 2 and graphics acceleration.' :
      'Game stopped after a runtime error. Reload to restart.'
    message.textContent = detail + ' Build ' + BUILD
    message.hidden = false
  }
  import.meta.hot?.dispose(life.dispose)
  try {
    const { launch } = await import('./main')
    if (!life.signal.aborted) launch(life, fail)
  } catch (error) { fail(error, 'launch') }
}
