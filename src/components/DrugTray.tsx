import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CATEGORY_LABEL,
  PRESCRIBABLE,
  PRESCRIBABLE_BY_ID,
  type DrugCategory,
} from '../data/prescribing'
import { useSim } from '../state/simStore'
import { Panel } from '../ui/primitives'
import drugIndex from '../data/drugIndex.json'

/** Agents that also have a compendium entry to link out to. */
const DOCUMENTED = new Set(drugIndex.map((d) => d.id))

const ORDER: DrugCategory[] = [
  'diuretic',
  'raas',
  'vasodilator',
  'sympatholytic',
  'calcium-blocker',
  'inotrope',
  'vasopressor',
  'antiarrhythmic',
  'other',
]

export function DrugTray() {
  const prescriptions = useSim((s) => s.prescriptions)
  const prescribe = useSim((s) => s.prescribe)
  const unprescribe = useSim((s) => s.unprescribe)
  const [query, setQuery] = useState('')
  const [openCat, setOpenCat] = useState<DrugCategory | null>('diuretic')

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    return PRESCRIBABLE.filter(
      (d) => d.name.toLowerCase().includes(q) || d.hook.toLowerCase().includes(q),
    ).slice(0, 12)
  }, [query])

  const active = new Map(prescriptions.map((p) => [p.id, p]))

  return (
    <Panel
      title="Prescribe"
      aside={prescriptions.length > 0 ? `${prescriptions.length} active` : undefined}
      bodyClass="flex min-h-0 flex-col"
    >
      <div className="shrink-0 border-b border-ink-600/50 p-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or mechanism…"
          aria-label="Search drugs"
          className="w-full rounded-lg border border-ink-600 bg-ink-850/80 px-2.5 py-1.5 text-[0.8rem] text-slate-200 placeholder:text-slate-600"
        />
      </div>

      {prescriptions.length > 0 && (
        <div className="shrink-0 border-b border-ink-600/50 p-2">
          <div className="mb-1.5 text-[0.62rem] font-semibold uppercase tracking-wider text-slate-500">
            On board
          </div>
          <ul className="flex flex-col gap-1">
            {prescriptions.map((rx) => {
              const spec = PRESCRIBABLE_BY_ID.get(rx.id)
              return (
                <li
                  key={rx.id}
                  className="flex items-center gap-2 rounded-lg border border-emerald-800/50 bg-emerald-950/30 px-2 py-1"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[0.78rem] font-medium text-emerald-200">
                      {spec?.name ?? rx.id}
                    </div>
                    <div className="truncate text-[0.65rem] text-emerald-400/70">
                      {rx.doseLabel}
                    </div>
                  </div>
                  <button
                    className="btn px-1.5 py-0.5 text-[0.68rem]"
                    onClick={() => unprescribe(rx.id)}
                    aria-label={`Stop ${spec?.name ?? rx.id}`}
                  >
                    stop
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-2">
        {matches ? (
          <ul className="flex flex-col gap-1.5">
            {matches.map((d) => (
              <DrugCard
                key={d.id}
                drug={d}
                active={active.get(d.id)?.dose}
                onPick={(dose, label) => prescribe(d.id, dose, label)}
              />
            ))}
            {matches.length === 0 && (
              <li className="p-3 text-center text-[0.75rem] text-slate-600">No match</li>
            )}
          </ul>
        ) : (
          ORDER.map((cat) => {
            const items = PRESCRIBABLE.filter((d) => d.category === cat)
            const open = openCat === cat
            const activeHere = items.filter((d) => active.has(d.id)).length
            return (
              <div key={cat} className="mb-1">
                <button
                  className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-ink-700/50"
                  onClick={() => setOpenCat(open ? null : cat)}
                  aria-expanded={open}
                >
                  <span className={`text-[0.6rem] text-slate-600 ${open ? 'rotate-90' : ''} transition-transform`}>
                    ▶
                  </span>
                  <span className="flex-1 text-[0.78rem] font-medium text-slate-300">
                    {CATEGORY_LABEL[cat]}
                  </span>
                  {activeHere > 0 && (
                    <span className="rounded-full bg-emerald-900/60 px-1.5 text-[0.62rem] text-emerald-300">
                      {activeHere}
                    </span>
                  )}
                  <span className="text-[0.65rem] text-slate-600">{items.length}</span>
                </button>
                {open && (
                  <ul className="flex flex-col gap-1.5 py-1 pl-1">
                    {items.map((d) => (
                      <DrugCard
                        key={d.id}
                        drug={d}
                        active={active.get(d.id)?.dose}
                        onPick={(dose, label) => prescribe(d.id, dose, label)}
                      />
                    ))}
                  </ul>
                )}
              </div>
            )
          })
        )}
      </div>
    </Panel>
  )
}

function DrugCard({
  drug,
  active,
  onPick,
}: {
  drug: (typeof PRESCRIBABLE)[number]
  active?: number
  onPick: (dose: number, label: string) => void
}) {
  return (
    <li
      className={`rounded-lg border px-2 py-1.5 transition-colors ${
        active !== undefined
          ? 'border-emerald-800/60 bg-emerald-950/20'
          : 'border-ink-600/60 bg-ink-850/40 hover:border-ink-500'
      }`}
    >
      <div className="flex items-baseline gap-2">
        <span className="text-[0.8rem] font-medium text-slate-200">{drug.name}</span>
        {DOCUMENTED.has(drug.id) && (
          <Link
            to={`/drugs/${drug.id}`}
            className="ml-auto text-[0.62rem] text-slate-500 underline-offset-2 hover:text-sky-300 hover:underline"
          >
            details
          </Link>
        )}
      </div>
      <div className="mb-1.5 text-[0.67rem] leading-snug text-slate-500">{drug.hook}</div>
      <div className="flex flex-wrap gap-1">
        {drug.doses.map((d) => (
          <button
            key={d.label}
            className={`btn px-1.5 py-0.5 text-[0.68rem] ${
              active === d.dose ? 'border-emerald-600 bg-emerald-900/50 text-emerald-200' : ''
            }`}
            onClick={() => onPick(d.dose, d.label)}
          >
            {d.label}
          </button>
        ))}
      </div>
    </li>
  )
}
