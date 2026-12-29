/** Local calendar day, deliberately independent of UTC and the Endless query. */
export function dailySeed(date = new Date()) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
}

export function dayLabel(seed: number) {
  const day = String(seed).padStart(8, '0')
  return day.slice(0, 4) + '-' + day.slice(4, 6) + '-' + day.slice(6)
}

export function isDay(key: string) {
  if (!/^\d{8}$/.test(key)) return false
  const date = new Date(dayLabel(Number(key)) + 'T12:00:00')
  return String(dailySeed(date)) === key
}
