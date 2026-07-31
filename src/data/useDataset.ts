import { useEffect, useState } from 'react'

/**
 * The researched datasets are large (about 700 kB in total), so they are served
 * from /public and fetched per route rather than bundled. Results are cached in
 * module scope so navigating back is instant.
 */
const cache = new Map<string, unknown>()
const inflight = new Map<string, Promise<unknown>>()

export function useDataset<T>(name: string): { data: T | null; error: string | null } {
  const [data, setData] = useState<T | null>((cache.get(name) as T) ?? null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (cache.has(name)) {
      setData(cache.get(name) as T)
      return
    }
    let alive = true
    let promise = inflight.get(name)
    if (!promise) {
      promise = fetch(`${import.meta.env.BASE_URL}data/${name}.json`).then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${r.statusText}`)
        return r.json()
      })
      inflight.set(name, promise)
    }
    promise
      .then((json) => {
        cache.set(name, json)
        inflight.delete(name)
        if (alive) setData(json as T)
      })
      .catch((e: Error) => {
        inflight.delete(name)
        if (alive) setError(e.message)
      })
    return () => {
      alive = false
    }
  }, [name])

  return { data, error }
}

/* ---------------------------------------------------------------- shapes */

export interface DrugRecord {
  id: string
  name: string
  aka?: string[]
  class: string
  classId: string
  target?: string
  site?: string
  moa?: string
  effects?: Record<string, number>
  effectNotes?: string
  uses?: string[]
  adverse?: string[]
  contra?: string[]
  pearls?: string[]
  electrolytes?: string | null
  sources?: string[]
  domains?: string[]
}

export interface ConditionRecord {
  id: string
  name: string
  category?: string
  oneLiner?: string
  mechanismChain?: string[]
  stateChanges?: Record<string, number>
  labs?: Record<string, unknown>
  exam?: string[]
  vignetteClues?: string[]
  drugsThatHelp?: string[]
  drugsThatHarm?: string[]
  pitfalls?: string[]
}

export interface LoopRecord {
  id: string
  name: string
  type: 'negative' | 'positive'
  nodes: string[]
  edges: { from: string; to: string; sign: '+' | '-'; label: string }[]
  timescale?: string
  clinicalRelevance?: string
  whenItGoesWrong?: string
}

export interface ConceptRecord {
  id: string
  title: string
  category?: string
  system?: string
  summary?: string
  keyEquations?: { name: string; formula: string; units?: string; notes?: string }[]
  facts?: string[]
  arrows?: { scenario: string; changes: Record<string, string>; explanation: string }[]
  pitfalls?: string[]
}
