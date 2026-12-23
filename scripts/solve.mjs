// Plays every level and writes how it won to src/solutions.json: npm run solve [-- 1-1 2-3 …]
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'

const FILE = resolve(import.meta.dirname, '../src/solutions.json'), HERE = import.meta.filename, args = process.argv.slice(2)
process.chdir(resolve(import.meta.dirname, '..'))
if (args[0] === '--one') {
  const { server, LEVELS, Round, Yard, SPARE } = await import('../tests/yard.mjs'), { dice, person, solve } = await import('../tests/solver.mjs')
  for (const id of args.slice(1)) {
    const level = LEVELS.find(l => l.id === id), still = new Yard(level); for (let i = 0; i < 600; i++) still.step()
    const moved = Math.max(...still.pieces.map((p, i) => p.gone ? 99 : Math.hypot(p.body.translation().x - level.parts[i][1], p.body.translation().y - level.parts[i][2])))
    const tugged = solve(level), plain = solve(level, [9999]), dull = plain.plays?.length, { plays, ways, share, left } = dull < tugged.plays?.length ? plain : tugged, stands = still.left === level.moths.length && moved < 0.2
    let people = ''
    if (plays) {
      const won = new Round(level, plays.length).replay(plays), rounds = Array.from({ length: 24 }, (_, i) => person(level, plays.length, dice(i * 7919 + 13)))
      people = `${won ? '' : 'REPLAY FAILS '}people win ${Math.round(rounds.filter(r => r.state === 'won').length / 0.24)}% of goes, ${[3, 2, 1].map(n => rounds.filter(r => r.stars === n).length).join('/')} with 3/2/1 stars of 24`
    }
    process.send({ id, plays, text: `${id} ${level.name.padEnd(20)} ${stands ? '' : `FALLS OVER (${still.left} of ${level.moths.length} left, ${moved.toFixed(2)} m) `}${plays ? `par ${plays.length}, ${(ways * 100).toFixed(1)}% of last shots win, ${(share * 100).toFixed(0)}% of first shots hit, ${dull ? `${dull} without tugs` : 'NEEDS TUGS'}; ${people}` : `NOT WON, ${left} left`}` })
  }
  await server.close(); process.disconnect()
} else {
  const { LEVELS, server } = await import('../tests/yard.mjs'), ids = args.length ? args : LEVELS.map(l => l.id); await server.close()
  const saved = JSON.parse(readFileSync(FILE, 'utf8')), out = [], count = Math.min(ids.length, Math.max(1, availableParallelism() - 3)), queue = [...ids]
  await Promise.all(Array.from({ length: count }, async () => {
    for (let id; (id = queue.shift());) await new Promise(done => { const child = spawn(process.execPath, [HERE, '--one', id], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); child.on('message', m => { out.push(m); if (m.plays) saved[m.id] = m.plays; else delete saved[m.id] }); child.on('exit', done) })
  }))
  console.log(out.sort((a, b) => a.id.localeCompare(b.id)).map(o => o.text).join('\n'))
  writeFileSync(FILE, `{\n${Object.keys(saved).sort().filter(id => LEVELS.some(l => l.id === id)).map(id => `  "${id}": ${JSON.stringify(saved[id])}`).join(',\n')}\n}\n`)
}
