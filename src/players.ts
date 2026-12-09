import type { Grip } from './math.ts'

export interface Player {
  id: string
  name: string
  number: number
  grip: Grip
  look: number
}

const roster = 'https://hawk.ru/'
export const catalog = [
  { id: 'okulov', name: 'Константин Окулов', number: 17, grip: -1, look: 0,
    sources: [roster, 'https://www.khl.ru/upload/draft/draft_2012_russian.pdf#page=2'] },
  { id: 'leivo', name: 'Джошуа Ливо', number: 90, grip: 1, look: 3,
    sources: [roster, 'https://www.nhl.com/flames/news/raising-the-bar-319513920'] },
  { id: 'poturalski', name: 'Эндрю Потуральски', number: 22, grip: 1, look: 4,
    sources: [roster, 'https://www.chicagowolves.com/wp-content/uploads/2021/10/2021-22-Bios-10-22.pdf#page=8'] },
  { id: 'sharipzyanov', name: 'Дамир Шарипзянов', number: 44, grip: -1, look: 1,
    sources: ['https://hawk.ru/players/211/'] },
  { id: 'gulyayev', name: 'Михаил Гуляев', number: 84, grip: -1, look: 2,
    sources: ['https://hawk.ru/players/354/'] },
] as const satisfies readonly (Player & { sources: readonly string[] })[]

export const defaultPlayer: Player = catalog[0]
export const looks = ['#f1ba95', '#bf825c', '#815038', '#d69d72', '#f2cead', '#9b6244'] as const
export const gripName = (grip: Grip) => grip === -1 ? 'Левый хват' : 'Правый хват'

export function cleanName(value: unknown, limit: number) {
  if (typeof value !== 'string') return null
  const name = value.trim().normalize('NFC')
  return name && Array.from(name).length <= limit && !/[\p{C}\p{Zl}\p{Zp}]/u.test(name) ? name : null
}

export function snapshot(value: unknown): Player | null {
  if (!value || typeof value !== 'object' || !('id' in value)) return null
  const real = catalog.find(player => player.id === value.id)
  return real ? { id: real.id, name: real.name, number: real.number, grip: real.grip, look: real.look } : null
}
