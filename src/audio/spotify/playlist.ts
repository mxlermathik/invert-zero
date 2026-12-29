const idPattern = /^[a-zA-Z0-9]{22}$/

export function spotifyPlaylist(raw: string): string | null {
  const value = raw.trim()
  if (idPattern.test(value)) return value
  const uri = /^spotify:(?:user:[^:]+:)?playlist:([a-zA-Z0-9]{22})$/.exec(value)
  if (uri) return uri[1]
  try {
    const url = new URL(/^open\.spotify\.com\//i.test(value) ? 'https://' + value : value)
    if (url.origin !== 'https://open.spotify.com' || url.username || url.password) return null
    const path = /^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?playlist\/([a-zA-Z0-9]{22})\/?$/i.exec(url.pathname)
    return path?.[1] ?? null
  } catch { return null }
}

export function playlistLinks(raw: string) {
  const id = spotifyPlaylist(raw)
  if (!id) return null
  return {
    id,
    uri: 'spotify:playlist:' + id,
    web: 'https://open.spotify.com/playlist/' + id,
    embed: 'https://open.spotify.com/embed/playlist/' + id,
  }
}
