export const SCENES = [
  { id: 'neon', name: 'Neon Brutalism', key: '1' },
  { id: 'park', name: 'Urban Park', key: '2' },
  { id: 'solar', name: 'Solar Atrium', key: '3' },
] as const

export type SceneId = typeof SCENES[number]['id']

export function sceneId(value: unknown): SceneId {
  return SCENES.find(s => s.id === value)?.id ?? SCENES[0].id
}

export function sceneKey(code: string) {
  return SCENES.find(s => code === 'Digit' + s.key || code === 'Numpad' + s.key)?.id
}
