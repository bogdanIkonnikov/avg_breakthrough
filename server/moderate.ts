import { database } from './database.ts'

const [command, userId] = process.argv.slice(2)
if (!['list', 'hide', 'show'].includes(command) ||
    (command !== 'list' && (!userId || !/^[1-9]\d{0,12}$/.test(userId)))) {
  console.error('node server/moderate.ts list | hide <account-id> | show <account-id>')
  process.exitCode = 1
} else {
  const db = database(process.env.DATABASE_PATH ?? './data/avangard.sqlite')
  if (command === 'list') console.table(db.prepare('SELECT id, nickname, hidden FROM users ORDER BY id').all())
  else {
    const result = db.prepare('UPDATE users SET hidden = ? WHERE id = ?').run(command === 'hide' ? 1 : 0, Number(userId))
    if (!result.changes) { console.error('Account not found'); process.exitCode = 1 }
  }
  db.close()
}
