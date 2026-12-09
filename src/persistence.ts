export function read<T>(key: string, valid: (value: unknown) => value is T, fallback: T): T {
  try {
    const value: unknown = JSON.parse(localStorage.getItem('avangard:' + key) ?? 'null')
    return valid(value) ? value : fallback
  } catch { return fallback }
}

export function save(key: string, value: unknown) {
  try { localStorage.setItem('avangard:' + key, JSON.stringify(value)) } catch { /* Storage is optional. */ }
}

export const boolean = (value: unknown): value is boolean => typeof value === 'boolean'
export interface RecordScore { tick: number; points: number }
export function record(value: unknown): value is RecordScore {
  if (!value || typeof value !== 'object') return false
  const score = value as RecordScore
  return Number.isSafeInteger(score.tick) && score.tick >= 0 &&
    Number.isSafeInteger(score.points) && score.points >= 0
}
export const seconds = (tick: number) => (tick / 60).toFixed(2).replace('.', ',')
