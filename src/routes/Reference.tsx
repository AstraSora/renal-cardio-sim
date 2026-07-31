import { useMemo, useState } from 'react'
import { useDataset, type ConceptRecord, type ConditionRecord } from '../data/useDataset'
import { Empty, Panel } from '../ui/primitives'

interface ReferenceBundle {
  normalValues: { parameter: string; value: string; units?: string; notes?: string }[]
  arrowTables: unknown[]
  tubularDisorders: Record<string, unknown>[]
  nephronSegments: Record<string, unknown>[]
  akiDiscriminators: unknown
}

type Tab = 'concepts' | 'conditions' | 'values' | 'tubular'

export default function Reference() {
  const concepts = useDataset<ConceptRecord[]>('concepts')
  const conditions = useDataset<ConditionRecord[]>('conditions')
  const reference = useDataset<ReferenceBundle>('reference')
  const [tab, setTab] = useState<Tab>('concepts')
  const [query, setQuery] = useState('')

  const TABS: { id: Tab; label: string; count?: number }[] = [
    { id: 'concepts', label: 'Physiology', count: concepts.data?.length },
    { id: 'conditions', label: 'Pathophysiology', count: conditions.data?.length },
    { id: 'values', label: 'Normal values', count: reference.data?.normalValues.length },
    { id: 'tubular', label: 'Tubular disorders', count: reference.data?.tubularDisorders.length },
  ]

  return (
    <div className="flex flex-col gap-3">
      <Panel bodyClass="flex flex-wrap items-center gap-2 p-3">
        <h1 className="text-lg font-semibold tracking-tight text-slate-50">Reference</h1>
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`btn text-[0.76rem] ${tab === t.id ? 'btn-primary' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.count !== undefined && (
                <span className="ml-1 text-[0.65rem] opacity-60">{t.count}</span>
              )}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search…"
          aria-label="Search reference"
          className="ml-auto w-56 rounded-lg border border-ink-600 bg-ink-850/80 px-2.5 py-1.5 text-[0.8rem] text-slate-200 placeholder:text-slate-600"
        />
      </Panel>

      {tab === 'concepts' && <Concepts data={concepts.data} query={query} />}
      {tab === 'conditions' && <Conditions data={conditions.data} query={query} />}
      {tab === 'values' && <NormalValues data={reference.data?.normalValues} query={query} />}
      {tab === 'tubular' && <Tubular data={reference.data?.tubularDisorders} />}
    </div>
  )
}

function Concepts({ data, query }: { data: ConceptRecord[] | null; query: string }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const filtered = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    if (!q) return data
    return data.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (c.summary ?? '').toLowerCase().includes(q) ||
        (c.facts ?? []).some((f) => f.toLowerCase().includes(q)),
    )
  }, [data, query])

  if (!data) return <Empty>Loading physiology…</Empty>

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {filtered.map((c) => {
        const open = openId === c.id
        return (
          <Panel
            key={c.id}
            title={c.title}
            aside={c.system}
            bodyClass="flex flex-col gap-2 p-3"
            className={open ? 'md:col-span-2 xl:col-span-3' : ''}
          >
            <p className="text-[0.84rem] leading-relaxed text-slate-400">{c.summary}</p>

            {c.keyEquations && c.keyEquations.length > 0 && (
              <ul className="flex flex-col gap-1">
                {c.keyEquations.slice(0, open ? undefined : 2).map((eq, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-ink-600/50 bg-ink-850/60 px-2 py-1.5"
                  >
                    <div className="text-[0.68rem] text-slate-500">{eq.name}</div>
                    <code className="tnum block text-[0.82rem] text-sky-200">{eq.formula}</code>
                    {open && eq.notes && (
                      <div className="mt-0.5 text-[0.72rem] text-slate-500">{eq.notes}</div>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {open && (
              <>
                {c.facts && (
                  <ul className="flex flex-col gap-1">
                    {c.facts.map((f, i) => (
                      <li key={i} className="flex gap-2 text-[0.82rem] leading-relaxed text-slate-300">
                        <span className="mt-1.5 shrink-0 text-[0.45rem] text-slate-600" aria-hidden>
                          ●
                        </span>
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
                {c.arrows && c.arrows.length > 0 && (
                  <div className="mt-1 overflow-x-auto">
                    <table className="w-full text-left text-[0.78rem]">
                      <thead>
                        <tr className="text-slate-500">
                          <th className="py-1 pr-3 font-medium">Scenario</th>
                          <th className="py-1 pr-3 font-medium">Changes</th>
                          <th className="py-1 font-medium">Why</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.arrows.map((a, i) => (
                          <tr key={i} className="border-t border-ink-700/60 align-top">
                            <td className="py-1.5 pr-3 text-slate-200">{a.scenario}</td>
                            <td className="py-1.5 pr-3">
                              <span className="flex flex-wrap gap-1">
                                {Object.entries(a.changes).map(([k, v]) => (
                                  <span
                                    key={k}
                                    className={`chip ${
                                      v === 'increase'
                                        ? 'text-emerald-400'
                                        : v === 'decrease'
                                          ? 'text-orange-400'
                                          : 'text-slate-500'
                                    }`}
                                  >
                                    {k} {v === 'increase' ? '↑' : v === 'decrease' ? '↓' : '↔'}
                                  </span>
                                ))}
                              </span>
                            </td>
                            <td className="py-1.5 text-slate-400">{a.explanation}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {c.pitfalls && c.pitfalls.length > 0 && (
                  <div className="rounded-lg border border-amber-900/50 bg-amber-950/20 p-2">
                    <div className="panel-title mb-1 text-amber-500/80">Pitfalls</div>
                    <ul className="flex flex-col gap-1">
                      {c.pitfalls.map((p, i) => (
                        <li key={i} className="text-[0.8rem] leading-relaxed text-amber-100/80">
                          {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            <button
              className="btn mt-auto self-start px-2 py-0.5 text-[0.7rem]"
              onClick={() => setOpenId(open ? null : c.id)}
            >
              {open ? 'Collapse' : 'Expand'}
            </button>
          </Panel>
        )
      })}
    </div>
  )
}

function Conditions({ data, query }: { data: ConditionRecord[] | null; query: string }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const filtered = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    if (!q) return data
    return data.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.oneLiner ?? '').toLowerCase().includes(q) ||
        (c.vignetteClues ?? []).some((v) => v.toLowerCase().includes(q)),
    )
  }, [data, query])

  if (!data) return <Empty>Loading pathophysiology…</Empty>

  return (
    <div className="flex flex-col gap-2">
      {filtered.map((c) => {
        const open = openId === c.id
        return (
          <Panel key={c.id} bodyClass="p-3">
            <button
              className="flex w-full items-baseline gap-2 text-left"
              onClick={() => setOpenId(open ? null : c.id)}
              aria-expanded={open}
            >
              <h3 className="text-[0.98rem] font-semibold text-slate-100">{c.name}</h3>
              {c.category && (
                <span className="chip shrink-0 text-slate-500">{c.category}</span>
              )}
              <span className="ml-auto text-slate-600">{open ? '−' : '+'}</span>
            </button>
            <p className="mt-1 text-[0.85rem] leading-relaxed text-slate-400">{c.oneLiner}</p>

            {open && (
              <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                {c.mechanismChain && (
                  <div>
                    <div className="panel-title mb-1.5">Mechanism</div>
                    <ol className="flex flex-col gap-1">
                      {c.mechanismChain.map((m, i) => (
                        <li key={i} className="flex gap-2 text-[0.82rem] leading-relaxed text-slate-300">
                          <span className="tnum mt-px shrink-0 text-[0.7rem] text-slate-600">
                            {i + 1}.
                          </span>
                          {m}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                <div className="flex flex-col gap-3">
                  {c.vignetteClues && c.vignetteClues.length > 0 && (
                    <div>
                      <div className="panel-title mb-1">Vignette clues</div>
                      <ul className="flex flex-wrap gap-1">
                        {c.vignetteClues.map((v, i) => (
                          <li key={i} className="chip text-sky-400">
                            {v}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {c.pitfalls && c.pitfalls.length > 0 && (
                    <div>
                      <div className="panel-title mb-1 text-amber-500/80">Pitfalls</div>
                      <ul className="flex flex-col gap-1">
                        {c.pitfalls.map((p, i) => (
                          <li key={i} className="text-[0.8rem] leading-relaxed text-amber-100/75">
                            {p}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}
          </Panel>
        )
      })}
    </div>
  )
}

function NormalValues({
  data,
  query,
}: {
  data?: { parameter: string; value: string; units?: string; notes?: string }[]
  query: string
}) {
  if (!data) return <Empty>Loading normal values…</Empty>
  const q = query.trim().toLowerCase()
  const rows = q ? data.filter((d) => d.parameter.toLowerCase().includes(q)) : data
  return (
    <Panel bodyClass="overflow-x-auto p-3">
      <table className="w-full text-left text-[0.84rem]">
        <thead>
          <tr className="text-slate-500">
            <th className="py-1.5 pr-4 font-medium">Parameter</th>
            <th className="py-1.5 pr-4 font-medium">Value</th>
            <th className="py-1.5 pr-4 font-medium">Units</th>
            <th className="py-1.5 font-medium">Notes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-ink-700/60">
              <td className="py-1.5 pr-4 text-slate-200">{r.parameter}</td>
              <td className="tnum py-1.5 pr-4 text-sky-200">{r.value}</td>
              <td className="py-1.5 pr-4 text-slate-500">{r.units}</td>
              <td className="py-1.5 text-slate-400">{r.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  )
}

function Tubular({ data }: { data?: Record<string, unknown>[] }) {
  if (!data) return <Empty>Loading tubular disorders…</Empty>
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      {data.map((d, i) => (
        <Panel key={i} title={String(d.name ?? d.id ?? '')} bodyClass="flex flex-col gap-1.5 p-3">
          {Object.entries(d)
            .filter(([k]) => !['name', 'id'].includes(k))
            .map(([k, v]) => (
              <div key={k}>
                <div className="panel-title">{k.replace(/([A-Z])/g, ' $1')}</div>
                <div className="text-[0.82rem] leading-relaxed text-slate-300">
                  {Array.isArray(v) ? v.join(' · ') : String(v)}
                </div>
              </div>
            ))}
        </Panel>
      ))}
    </div>
  )
}
