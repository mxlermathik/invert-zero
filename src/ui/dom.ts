export function get<T extends HTMLElement = HTMLElement>(id: string) {
  const element = document.getElementById(id)
  if (!element) throw new Error('Missing element #' + id)
  return element as T
}
