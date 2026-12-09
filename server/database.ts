import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { BALANCE as B } from '../src/balance.ts'

export function database(filename: string) {
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
  const version = db.prepare('PRAGMA user_version').get()!.user_version
  if (version === 0) {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(readFileSync(new URL('../migrations/001.sql', import.meta.url), 'utf8'))
      db.exec('PRAGMA user_version = 1; COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      db.close()
      throw error
    }
  }
  if (Number(version) > 1) throw new Error('Database schema is newer than this server')
  db.prepare('INSERT OR IGNORE INTO rules VALUES (?)').run(B.version)
  return db
}
