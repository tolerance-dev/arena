// Reads and deletes the letters people left on a duck site; run by `server.sh letters` inside the site's container.
//   list         the newest 100 letters
//   delete ID…   removes letters: whoever got one is sent another, its author's count goes down
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const [command = 'list', ...ids] = process.argv.slice(2)
const opus = existsSync(`${process.env.DATA_DIR}/letters.db`)
const db = new DatabaseSync(`${process.env.DATA_DIR}/${opus ? 'letters.db' : 'post.sqlite'}`, { timeout: 5000 })

if (command === 'list') {
  const rows = db.prepare(opus
    ? 'SELECT id, author, text, sign FROM letters ORDER BY id DESC LIMIT 100'
    : "SELECT id, sender AS author, body AS text, '' AS sign FROM letters ORDER BY id DESC LIMIT 100").all()
  for (const l of rows) console.log(`${l.id}\t${l.author.slice(0, 8)}\t${JSON.stringify(l.text)}${l.sign ? ` — ${JSON.stringify(l.sign)}` : ''}`)
  console.log(`${db.prepare('SELECT count(*) AS n FROM letters').get().n} letters in all`)
} else if (command === 'delete' && ids.length && ids.every((id) => /^\d+$/.test(id))) {
  for (const id of ids.map(Number)) {
    db.exec('BEGIN IMMEDIATE')
    if (opus) db.prepare('DELETE FROM deliveries WHERE letter_id = ?').run(id)
    const { changes } = db.prepare('DELETE FROM letters WHERE id = ?').run(id)
    db.exec('COMMIT')
    console.log(changes ? `deleted ${id}` : `no letter ${id}`)
  }
} else {
  console.error('usage: list | delete ID…')
  process.exit(2)
}
