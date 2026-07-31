/**
 * Normalises the researched Step 1 datasets in /research into the shapes the
 * app consumes, written to /public/data so they can be fetched per-route
 * instead of bloating the main bundle.
 *
 * Run with: npm run build:data
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'research')
const out = join(root, 'public', 'data')
mkdirSync(out, { recursive: true })

const read = (f) => JSON.parse(readFileSync(join(src, f), 'utf8'))
const has = (f) => readdirSync(src).includes(f)

const DRUG_FILES = [
  'drugs.diuretics.json',
  'drugs.raas-htn.json',
  'drugs.hf-inotropes.json',
  'drugs.antiarrhythmics.json',
  'drugs.lipids-thrombosis.json',
]

// ---------------------------------------------------------------------------
// Drugs
// ---------------------------------------------------------------------------

const drugs = new Map()
const extras = {}

for (const file of DRUG_FILES) {
  if (!has(file)) {
    console.warn(`  ! missing ${file}, skipping`)
    continue
  }
  const data = read(file)
  for (const [key, value] of Object.entries(data)) {
    if (key === 'drugs' || key === 'domain') continue
    if (Array.isArray(value) || typeof value === 'object') extras[key] = value
  }
  for (const drug of data.drugs ?? []) {
    const existing = drugs.get(drug.id)
    if (!existing) {
      drugs.set(drug.id, { ...drug, domains: [data.domain] })
      continue
    }
    // The same agent legitimately appears in more than one dataset (verapamil is
    // both an antihypertensive and a class IV antiarrhythmic). Merge rather than
    // let one view of the drug silently overwrite the other.
    existing.domains.push(data.domain)
    for (const field of ['uses', 'adverse', 'contra', 'pearls', 'aka', 'sources']) {
      const merged = [...(existing[field] ?? []), ...(drug[field] ?? [])]
      existing[field] = [...new Set(merged)]
    }
    existing.effects = { ...(drug.effects ?? {}), ...(existing.effects ?? {}) }
    if ((drug.moa ?? '').length > (existing.moa ?? '').length) existing.moa = drug.moa
  }
}

const drugList = [...drugs.values()].sort((a, b) => a.name.localeCompare(b.name))

// ---------------------------------------------------------------------------
// Concepts, conditions, loops
// ---------------------------------------------------------------------------

const renal = has('concepts.renal.json') ? read('concepts.renal.json') : {}
const cardio = has('concepts.cardio.json') ? read('concepts.cardio.json') : {}
const path = has('concepts.pathophys.json') ? read('concepts.pathophys.json') : {}
const model = has('concepts.quantmodel.json') ? read('concepts.quantmodel.json') : {}

const concepts = [
  ...(renal.concepts ?? []).map((c) => ({ ...c, system: 'renal' })),
  ...(cardio.concepts ?? []).map((c) => ({ ...c, system: 'cardiovascular' })),
]

const reference = {
  normalValues: cardio.normalValues ?? [],
  arrowTables: renal.arrowTables ?? [],
  tubularDisorders: renal.tubularDisorders ?? [],
  nephronSegments: extras.nephronSegments ?? [],
  raasCascade: extras.raasCascade ?? [],
  cardiacActionPotential: extras.cardiacActionPotential ?? [],
  shockProfiles: extras.shockProfiles ?? [],
  lipidEffectTable: extras.lipidEffectTable ?? [],
  antianginalTable: extras.antianginalTable ?? [],
  akiDiscriminators: path.akiDiscriminators ?? [],
  ecgElectrolyteCorrelates: path.ecgElectrolyteCorrelates ?? [],
}

const bundles = {
  'drugs.json': drugList,
  'concepts.json': concepts,
  'conditions.json': path.conditions ?? [],
  'loops.json': model.feedbackLoops ?? [],
  'reference.json': reference,
}

for (const [name, payload] of Object.entries(bundles)) {
  writeFileSync(join(out, name), JSON.stringify(payload))
  const n = Array.isArray(payload) ? payload.length : Object.keys(payload).length
  const kb = (JSON.stringify(payload).length / 1024).toFixed(0)
  console.log(`  ${name.padEnd(18)} ${String(n).padStart(4)} entries  ${kb} kB`)
}

// A tiny index is bundled with the app so search and routing work before the
// heavy payloads have loaded.
const index = drugList.map((d) => ({
  id: d.id,
  name: d.name,
  class: d.class,
  classId: d.classId,
  site: d.site,
}))
writeFileSync(join(root, 'src', 'data', 'drugIndex.json'), JSON.stringify(index, null, 0))
console.log(`  drugIndex.json     ${String(index.length).padStart(4)} entries (bundled)`)
