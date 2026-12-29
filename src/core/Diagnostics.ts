import { version } from '../../package.json'

const commit = import.meta.env.VITE_COMMIT_SHA
export const BUILD = version + (typeof commit === 'string' && /^[a-f0-9]{7,64}$/i.test(commit) ? '+' + commit.slice(0, 12) : '')

/** Only include local code locations. Messages, URLs, input data and OAuth responses may be private. */
export function diagnostic(area: string, error: unknown) {
  const name = error instanceof Error && /^[a-zA-Z]{1,48}$/.test(error.name) ? error.name : 'Error'
  const locations = error instanceof Error ? (error.stack ?? '').split('\n').slice(1)
    .map(line => /\/([\w.-]+\.(?:js|ts))(?:\?[^ :)]*)?:(\d+):(\d+)\)?$/.exec(line))
    .filter(match => match !== null).slice(0, 4).map(match => match.slice(1).join(':')) : []
  return { build: BUILD, area, name, locations }
}

export function reportError(area: string, error: unknown) {
  console.error('INVERT // ZERO', diagnostic(area, error))
}

export function reportWarning(area: string, error?: unknown) {
  console.warn('INVERT // ZERO', diagnostic(area, error))
}

export function observeErrors(signal: AbortSignal) {
  window.addEventListener('error', event => reportError('window.error', event.error), { signal })
  window.addEventListener('unhandledrejection', event => reportError('window.rejection', event.reason), { signal })
}
