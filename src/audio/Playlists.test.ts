import { describe, expect, it } from 'vitest'
import { playlistLinks, spotifyPlaylist } from './spotify/playlist'
import { youtubeLinks, youtubePlaylist } from './YouTube'
import { isAudioFile } from './Radio'

const id = 'aB2cdE3fgH4ijK5lmN6opQ'
const list = 'PL_12xY-34abCDEfghIJk78'

describe('Playlist input validation', () => {
  it.each([id, 'spotify:playlist:' + id, 'spotify:user:someone:playlist:' + id,
    'https://open.spotify.com/playlist/' + id + '?si=a#details',
    'https://open.spotify.com/intl-de/playlist/' + id + '/', 'open.spotify.com/playlist/' + id,
    'https://open.spotify.com/embed/playlist/' + id])('extracts Spotify playlist %s', value => {
    expect(spotifyPlaylist(' ' + value + ' ')).toBe(id)
    expect(playlistLinks(value)).toEqual({ id, uri: 'spotify:playlist:' + id,
      web: 'https://open.spotify.com/playlist/' + id, embed: 'https://open.spotify.com/embed/playlist/' + id })
  })

  it.each(['', 'abc', id + 'x', 'spotify:album:' + id, 'spotify:track:' + id, 'spotify:playlist:invalid-ID',
    'https://open.spotify.com/track/' + id, 'https://open.spotify.com/playlist/' + id + '/other',
    'https://open.spotify.com.example.org/playlist/' + id, 'http://open.spotify.com/playlist/' + id,
    'https://x@open.spotify.com/playlist/' + id, 'javascript:alert(1)'])('rejects invalid Spotify value %s', value => {
    expect(spotifyPlaylist(value)).toBeNull()
    expect(playlistLinks(value)).toBeNull()
  })

  it.each([list, 'https://music.youtube.com/playlist?list=' + list + '&si=abc',
    'https://music.youtube.com/browse/VL' + list, 'music.youtube.com/playlist?list=' + list,
    'https://www.youtube.com/watch?v=test&list=' + list, 'https://youtube.com/playlist?list=' + list,
    'https://youtu.be/abcd?list=' + list])('parses YouTube Music %s', value => {
    expect(youtubePlaylist(value)).toBe(list)
    expect(youtubeLinks(value)).toEqual({ id: list, music: 'https://music.youtube.com/playlist?list=' + list,
      embed: 'https://www.youtube-nocookie.com/embed/videoseries?list=' + list })
  })

  it.each(['RDAMVMxyz123', 'OLAK5uy_music_22', 'UUn12k5ab98', 'LM'])('accepts playlist family %s',
    value => expect(youtubePlaylist(value)).toBe(value))

  it.each(['', 'abc', 'https://music.youtube.com/watch?v=some-video', 'https://youtube.com.evil.example?list=' + list,
    'https://www.youtube.com/playlist?list=PL%3Cscript%3E', 'https://youtube.com/playlist?list=' + list + '&list=WL',
    'https://x@music.youtube.com/?list=' + list, 'https://youtube.com:8080/?list=' + list, 'javascript:alert(1)'])(
    'rejects malformed or non-YouTube links %s', value => expect(youtubeLinks(value)).toBeNull())

  it('allows only nonempty local audio with the advertised extensions', () => {
    for (const name of ['sample.mp3', 'SAMPLE.WAV', 'audio 1.ogg']) expect(isAudioFile({ name, size: 12 })).toBe(true)
    expect(isAudioFile({ name: 'empty.mp3', size: 0 })).toBe(false)
    expect(isAudioFile({ name: 'audio.ogg.js', size: 1 })).toBe(false)
  })
})
