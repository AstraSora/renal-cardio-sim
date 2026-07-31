import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useDataset, type DrugRecord } from '../data/useDataset'
import { PRESCRIBABLE_BY_ID } from '../data/prescribing'
import { useSim } from '../state/simStore'
import { Empty, Panel } from '../ui/primitives'

export default function Drugs() {
  const { data, error } = useDataset<DrugRecord[]>('drugs')
  const { id } = useParams()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [classFilter, setClassFilter] = useState<string>('all')

  const classes = useMemo(() => {
    if (!data) return []
    const counts = new Map<string, number>()
    for (const d of data) counts.set(d.classId, (counts.get(d.classId) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [data])

  const filtered = useMemo(() => {
    if (!data) return []
    const q = query.trim().toLowerCase()
    return data.filter((d) => {
      if (classFilter !== 'all' && d.classId !== classFilter) return false
      if (!q) return true
      return (
        d.name.toLowerCase().includes(q) ||
        d.class.toLowerCase().includes(q) ||
        (d.target ?? '').toLowerCase().includes(q) ||
        (d.moa ?? '').toLowerCase().includes(q) ||
        (d.adverse ?? []).some((a) => a.toLowerCase().includes(q))
      )
    })
  }, [data, query, classFilter])

  const selected = data?.find((d) => d.id === id) ?? null

  if (error) return <Empty>Could not load the drug dataset: {error}</Empty>
  if (!data) return <Empty>Loading pharmacology…</Empty>

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[330px_minmax(0,1fr)]">
      <Panel
        title="Agents"
        aside={`${filtered.length} of ${data.length}`}
        bodyClass="flex min-h-0 flex-col"
        className="lg:max-h-[calc(100vh-7rem)] lg:sticky lg:top-16"
      >
        <div className="shrink-0 space-y-2 border-b border-ink-600/50 p-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, target, mechanism, adverse effect…"
            aria-label="Search pharmacology"
            className="w-full rounded-lg border border-ink-600 bg-ink-850/80 px-2.5 py-1.5 text-[0.8rem] text-slate-200 placeholder:text-slate-600"
          />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter by drug class"
            className="w-full rounded-lg border border-ink-600 bg-ink-850 px-2 py-1.5 text-[0.78rem] text-slate-300"
          >
            <option value="all">All classes</option>
            {classes.map(([c, n]) => (
              <option key={c} value={c}>
                {c.replace(/-/g, ' ')} ({n})
              </option>
            ))}
          </select>
        </div>
        <ul className="scroll-thin min-h-0 flex-1 overflow-y-auto p-1.5">
          {filtered.map((d) => (
            <li key={d.id}>
              <button
                onClick={() => navigate(`/drugs/${d.id}`)}
                className={`w-full rounded-lg px-2 py-1.5 text-left transition-colors ${
                  d.id === id ? 'bg-ink-600/70' : 'hover:bg-ink-700/50'
                }`}
              >
                <div className="text-[0.82rem] font-medium text-slate-200">{d.name}</div>
                <div className="truncate text-[0.66rem] text-slate-500">{d.class}</div>
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      {selected ? <DrugDetail drug={selected} /> : <DrugSplash count={data.length} />}
    </div>
  )
}

function DrugSplash({ count }: { count: number }) {
  return (
    <Panel bodyClass="p-6">
      <h2 className="mb-2 text-xl font-semibold text-slate-100">Pharmacology</h2>
      <p className="max-w-2xl text-[0.9rem] leading-relaxed text-slate-400">
        {count} agents relevant to renal and cardiovascular Step 1, each written
        up by mechanism: the exact molecular target, where in the nephron or the
        action potential it acts, what it does to the numbers, and the adverse
        effects worth recognising in a vignette. Agents the simulator can model
        carry a <span className="text-emerald-300">Prescribe</span> button that
        drops them straight into the patient.
      </p>
      <p className="mt-3 text-[0.8rem] text-slate-500">Pick an agent on the left to begin.</p>
    </Panel>
  )
}

function DrugDetail({ drug }: { drug: DrugRecord }) {
  const prescribable = PRESCRIBABLE_BY_ID.get(drug.id)
  const prescribe = useSim((s) => s.prescribe)
  const navigate = useNavigate()

  return (
    <Panel bodyClass="scroll-thin overflow-y-auto p-4 lg:max-h-[calc(100vh-7rem)]">
      <header className="mb-4">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-50">{drug.name}</h2>
          {drug.aka && drug.aka.length > 0 && (
            <span className="text-[0.78rem] text-slate-500">({drug.aka.join(', ')})</span>
          )}
        </div>
        <p className="mt-1 text-[0.88rem] text-slate-400">{drug.class}</p>
        {prescribable && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[0.7rem] uppercase tracking-wider text-slate-500">
              Prescribe in the simulator
            </span>
            {prescribable.doses.map((d) => (
              <button
                key={d.label}
                className="btn btn-primary px-2 py-1 text-[0.72rem]"
                onClick={() => {
                  prescribe(drug.id, d.dose, d.label)
                  navigate('/sim')
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Field label="Target">{drug.target}</Field>
        <Field label="Site of action">{drug.site}</Field>
      </div>

      <Section title="Mechanism">
        <p className="text-[0.88rem] leading-relaxed text-slate-300">{drug.moa}</p>
        {drug.effectNotes && (
          <p className="mt-2 rounded-lg border border-ink-600/60 bg-ink-850/50 p-2.5 text-[0.82rem] leading-relaxed text-slate-400">
            {drug.effectNotes}
          </p>
        )}
      </Section>

      {drug.effects && Object.keys(drug.effects).length > 0 && (
        <Section title="Net effect">
          <ul className="flex flex-wrap gap-1.5">
            {Object.entries(drug.effects)
              .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
              .map(([k, v]) => (
                <li
                  key={k}
                  className={`chip ${v > 0 ? 'text-emerald-400' : v < 0 ? 'text-orange-400' : 'text-slate-500'}`}
                >
                  <span aria-hidden>{v > 0 ? '↑'.repeat(Math.min(Math.abs(v), 3)) : v < 0 ? '↓'.repeat(Math.min(Math.abs(v), 3)) : '–'}</span>
                  {humanise(k)}
                </li>
              ))}
          </ul>
        </Section>
      )}

      <ListSection title="Clinical uses" items={drug.uses} />
      <ListSection title="Adverse effects" items={drug.adverse} tone="warn" />
      <ListSection title="Contraindications & cautions" items={drug.contra} tone="bad" />
      <ListSection title="High-yield pearls" items={drug.pearls} tone="good" />

      {drug.electrolytes && (
        <Section title="Electrolyte & acid–base consequences">
          <p className="text-[0.86rem] leading-relaxed text-slate-300">{drug.electrolytes}</p>
        </Section>
      )}

      {drug.sources && drug.sources.length > 0 && (
        <p className="mt-5 border-t border-ink-700/60 pt-3 text-[0.68rem] text-slate-600">
          Sources: {drug.sources.join(' · ')}
        </p>
      )}

      <p className="mt-2 text-[0.68rem] text-slate-600">
        <Link to="/drugs" className="underline-offset-2 hover:text-slate-400 hover:underline">
          ← all agents
        </Link>
      </p>
    </Panel>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="panel-title mb-1.5">{title}</h3>
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children?: React.ReactNode }) {
  if (!children) return null
  return (
    <div>
      <div className="panel-title mb-0.5">{label}</div>
      <div className="text-[0.84rem] leading-snug text-slate-300">{children}</div>
    </div>
  )
}

function ListSection({
  title,
  items,
  tone = 'plain',
}: {
  title: string
  items?: string[]
  tone?: 'plain' | 'warn' | 'bad' | 'good'
}) {
  if (!items || items.length === 0) return null
  const marker = {
    plain: 'text-slate-600',
    warn: 'text-amber-500',
    bad: 'text-rose-500',
    good: 'text-emerald-500',
  }[tone]
  return (
    <Section title={title}>
      <ul className="flex flex-col gap-1">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2 text-[0.85rem] leading-relaxed text-slate-300">
            <span className={`mt-1.5 shrink-0 text-[0.5rem] ${marker}`} aria-hidden>
              ●
            </span>
            <span>{it}</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

/**
 * Effect keys are simulator variable names. Spelling them out beats
 * regex-splitting on capitals, which turns `serumHCO3` into "Serum H C O3".
 */
const EFFECT_LABEL: Record<string, string> = {
  map: 'MAP',
  co: 'Cardiac output',
  hr: 'Heart rate',
  sv: 'Stroke volume',
  svr: 'SVR',
  gfr: 'GFR',
  rbf: 'Renal blood flow',
  adh: 'ADH',
  contractility: 'Contractility',
  venousTone: 'Venous tone',
  preload: 'Preload',
  afterload: 'Afterload',
  bloodVolume: 'Blood volume',
  filtrationFraction: 'Filtration fraction',
  reninActivity: 'Renin',
  angiotensinII: 'Angiotensin II',
  aldosterone: 'Aldosterone',
  sympatheticTone: 'Sympathetic tone',
  natriuresis: 'Na⁺ excretion',
  kaliuresis: 'K⁺ excretion',
  urineOutput: 'Urine output',
  serumK: 'K⁺',
  serumNa: 'Na⁺',
  serumCa: 'Ca²⁺',
  serumMg: 'Mg²⁺',
  serumHCO3: 'HCO₃⁻',
  serumCr: 'Creatinine',
  uricAcid: 'Uric acid',
  myocardialO2Demand: 'Myocardial O₂ demand',
  conductionAV: 'AV conduction',
  automaticity: 'Automaticity',
  apd: 'Action potential duration',
  qtInterval: 'QT',
  prInterval: 'PR',
  qrsDuration: 'QRS',
}

function humanise(key: string) {
  return (
    EFFECT_LABEL[key] ??
    key
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/^./, (c) => c.toUpperCase())
  )
}
