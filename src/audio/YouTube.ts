const hosts = new Set(['music.youtube.com', 'youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'])
const pattern = /^(?:(?:PL|OLAK5uy|RD|UU|LL|FL|UL|TL|VL|PU)[a-zA-Z0-9_-]{5,120}|WL|LL|LM)$/

export function youtubePlaylist(raw: string): string | null {
  const value = raw.trim()
  if (pattern.test(value)) return value
  try {
    const url = new URL(/^([\w-]+\.)?youtube\.com\//i.test(value) ? 'https://' + value : value)
    if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.port || url.username || url.password) return null
    const ids = url.searchParams.getAll('list')
    if (url.hostname === 'music.youtube.com' && !ids.length) {
      const browse = /^\/browse\/VL([\w-]+)\/?$/.exec(url.pathname)
      return browse && pattern.test(browse[1]) ? browse[1] : null
    }
    if (ids.length !== 1 || !pattern.test(ids[0])) return null
    return ids[0]
  } catch { return null }
}

export function youtubeLinks(raw: string) {
  const id = youtubePlaylist(raw)
  if (!id) return null
  return {
    id,
    music: 'https://music.youtube.com/playlist?list=' + id,
    embed: 'https://www.youtube-nocookie.com/embed/videoseries?list=' + id,
  }
}

const YOUTUBE_KEY = 'invert-zero.youtube.playlist'
export function savedYouTube() {
  try { return youtubePlaylist(localStorage.getItem(YOUTUBE_KEY) ?? '') ?? '' } catch { return '' }
}
export function saveYouTube(value: string) {
  const id = youtubePlaylist(value)
  try {
    if (id) localStorage.setItem(YOUTUBE_KEY, id)
    else if (!value.trim()) localStorage.removeItem(YOUTUBE_KEY)
  } catch { /* Private mode */ }
}
