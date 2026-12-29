import { get } from './dom'

export function formatSeed(seed: number, base: string) {
  // Only share the tower. Never carry other query parameters or fragments across.
  const url = new URL('/', base)
  url.searchParams.set('seed', String(seed))
  return { label: 'SEED ' + seed, query: url.search, link: url.href }
}

export function showSeedLink(seed: number) {
  const { query, link } = formatSeed(seed, location.href)
  const field = get('seed-link')
  const button = get<HTMLButtonElement>('copy-seed')
  const status = get('copy-status')
  field.textContent = query
  status.textContent = 'Copy link'
  button.onclick = async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      if (button.onclick === copy) status.textContent = 'Copied'
    } catch {
      // In an insecure context or with clipboard access denied, offer a manual copy.
      if (button.onclick !== copy || !button.getClientRects().length) return
      field.textContent = link
      window.getSelection()?.selectAllChildren(field)
      status.textContent = 'Copy manually'
    }
  }
}
