export interface Jersey {
  mark: string
  cloth: number
  accent: number
  stripe: number
  helmet: number
}

export const homeJersey: Jersey = {
  mark: 'ОМСК', cloth: 0x242630, accent: 0xb41136, stripe: 0xf3ece6, helmet: 0x191c25,
}

const awayJerseys: readonly Jersey[] = [
  { mark: 'АК БАРС', cloth: 0xf2eee6, accent: 0x0b7048, stripe: 0xaf2040, helmet: 0xf3eee6 },
  { mark: 'ДИНАМО', cloth: 0xf2f2eb, accent: 0x125ba9, stripe: 0x193b78, helmet: 0xf2f2eb },
  { mark: 'ТРАКТОР', cloth: 0xf1edeb, accent: 0x252731, stripe: 0x737680, helmet: 0xf0f0eb },
  { mark: 'САЛАВАТ', cloth: 0xf2f2eb, accent: 0x14794a, stripe: 0x205d92, helmet: 0xf2f2eb },
  { mark: 'СИБИРЬ', cloth: 0xf1f1f2, accent: 0x233d70, stripe: 0x71a1ce, helmet: 0xf0f0f3 },
  { mark: 'ЛОКО', cloth: 0xf4eeeb, accent: 0xb72636, stripe: 0x1b315b, helmet: 0xf2eeeb },
]

export function awayJersey(seed: number, opponentId: number) {
  let index = seed ^ Math.imul(opponentId + 1, 0x9e3779b9)
  index = Math.imul(index ^ (index >>> 16), 0x21f0aaad)
  return awayJerseys[((index ^ (index >>> 15)) >>> 0) % awayJerseys.length]
}
