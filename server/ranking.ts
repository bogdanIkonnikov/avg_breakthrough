import type { DatabaseSync } from 'node:sqlite'

const ranked = `WITH Best AS (
  SELECT u.id AS user_id,
    CASE WHEN u.hidden = 1 THEN 'Имя скрыто' ELSE COALESCE(u.nickname, 'Игрок') END AS nickname,
    r.player, s.ticks, s.points, s.confirmed, r.id,
    ROW_NUMBER() OVER (PARTITION BY u.id ORDER BY s.ticks DESC, s.points DESC, s.confirmed, r.id) AS best
  FROM results s JOIN runs r ON r.id = s.run_id JOIN users u ON u.id = r.user_id
  WHERE r.version = ? AND r.status = 'confirmed'
), Places AS (
  SELECT user_id, nickname, player, ticks, points,
    ROW_NUMBER() OVER (ORDER BY ticks DESC, points DESC, confirmed, id) AS place
  FROM Best WHERE best = 1
)
SELECT nickname, player, ticks, points, place, user_id FROM Places
WHERE place <= 100 OR user_id = ? ORDER BY place`

export function ranking(db: DatabaseSync, version: string, user: number) {
  const results = db.prepare(ranked).all(version, user).map(row => ({
    own: row.user_id === user, nickname: String(row.nickname), player: JSON.parse(String(row.player)),
    ticks: Number(row.ticks), points: Number(row.points), place: Number(row.place),
  }))
  return { version, top: results.filter(row => row.place <= 100), own: results.find(row => row.own) ?? null }
}
