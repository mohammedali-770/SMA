#!/usr/bin/env node
// Checks one delta slice's records (or all). node check-delta.mjs DELTA-07 | all
import fs from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = dirname(fileURLToPath(import.meta.url))
const slices = JSON.parse(fs.readFileSync(join(HERE, 'slices.json'), 'utf8'))
const blobs = JSON.parse(fs.readFileSync(join(HERE, 'blobs.json'), 'utf8'))
const FIELDS = ['Severity','Aspect','Where','Effective','What is wrong','Evidence','How to reproduce or confirm','Impact','Confidence','Suggested fix','Live step implied']
const arg = process.argv[2] || 'all'
const want = arg === 'all' ? slices : slices.filter((s) => s.id === arg)
let bad = 0
for (const s of want) {
  const p = []
  const tsv = join(HERE, s.id + '.tsv'), md = join(HERE, s.id + '.md')
  if (!fs.existsSync(tsv)) p.push('missing ' + s.id + '.tsv')
  if (!fs.existsSync(md)) p.push('missing ' + s.id + '.md')
  if (!p.length) {
    const lines = fs.readFileSync(tsv, 'utf8').split('\n').filter(Boolean)
    if (lines[0] !== 'path\tblob\tranges\tverdict\tfindings\tnote') p.push('bad tsv header')
    const rows = new Map(lines.slice(1).map((l) => { const c = l.split('\t'); return [c[0], c] }))
    const mdt = fs.readFileSync(md, 'utf8')
    for (const f of s.files) {
      const c = rows.get(f)
      if (!c) { p.push('no row for ' + f); continue }
      if (c.length !== 6) p.push(f + ': need 6 columns')
      if (c[1] !== (blobs[f] || '').slice(0, 12)) p.push(f + ': blob must be ' + (blobs[f] || '').slice(0, 12))
      if (!/^(inspected|\d+-\d+(,\d+-\d+)*)$/.test(c[2] || '')) p.push(f + ': bad ranges')
      if (!/^(clean|findings)$/.test(c[3] || '')) p.push(f + ': verdict clean|findings')
      if (c[3] === 'findings') for (const id of (c[4] || '').split(',').map((x) => x.trim()).filter(Boolean)) if (!mdt.includes('### ' + id)) p.push(f + ': finding ' + id + ' not in md')
      if (c[3] === 'findings' && !(c[4] || '').trim()) p.push(f + ': findings verdict needs ids')
      if ((c[5] || '').trim().length < 40) p.push(f + ': note under 40 chars')
    }
    for (const k of rows.keys()) if (!s.files.includes(k)) p.push('row for file not in slice: ' + k)
    const parts = mdt.split(/^### /m).slice(1).filter((x) => x.startsWith('F-'))
    for (const part of parts) {
      const id = part.split(/\s/)[0]
      for (const fld of FIELDS) if (!new RegExp('^- ' + fld.replace(/[?]/g, '\\?') + ':', 'm').test(part)) p.push(id + ' missing field ' + fld)
      const sev = (part.match(/^- Severity:\s*(\w+)/m) || [])[1]
      if (!['critical','high','medium','low','info'].includes((sev || '').toLowerCase())) p.push(id + ' bad severity')
      const conf = (part.match(/^- Confidence:\s*(\w+)/m) || [])[1]
      if (!/^(confirmed|likely|suspected)$/i.test(conf || '')) p.push(id + ' bad confidence')
    }
    if (!parts.length && !/No findings\./.test(mdt)) p.push('md has no findings and no "No findings."')
    if (!/^## Earlier findings touched/m.test(mdt)) p.push('missing "## Earlier findings touched"')
    if (!/^## Not verified/m.test(mdt)) p.push('missing "## Not verified"')
  }
  if (p.length) { bad++; console.log(s.id + ': ' + p.length + ' problem(s)'); p.slice(0, 10).forEach((x) => console.log('  - ' + x)) }
  else console.log(s.id + ': OK')
}
process.exit(bad ? 1 : 0)
