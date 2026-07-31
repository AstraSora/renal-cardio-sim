import { useMemo, useState } from 'react'
import { useDataset, type LoopRecord } from '../data/useDataset'
import { useSim } from '../state/simStore'
import { Empty, Panel } from '../ui/primitives'

/** Live value for a node, so the diagram reads as a state, not just a picture. */
const NODE_VALUE: Record<string, (s: ReturnType<typeof useSim.getState>['state']) => number> = {
  map: (s) => s.map,
  co: (s) => s.co,
  hr: (s) => s.hr,
  sv: (s) => s.svLeft * 1000,
  svr: (s) => s.svr,
  contractility: (s) => s.ef * 100,
  venousTone: (s) => s.cvp,
  preload: (s) => s.pcwp,
  bloodVolume: (s) => s.bloodVolume,
  ecfVolume: (s) => s.ecfWater,
  sympatheticTone: (s) => s.sympathetic,
  reninActivity: (s) => s.renin,
  angiotensinII: (s) => s.angII,
  aldosterone: (s) => s.aldo,
  adh: (s) => s.adh,
  anp: (s) => s.anp,
  gfr: (s) => s.gfr * 1000,
  rbf: (s) => s.rbf * 1000,
  natriuresis: (s) => s.unaV,
  urineOutput: (s) => s.urineOutput,
  serumNa: (s) => s.serumNa,
  serumK: (s) => s.serumK,
  plasmaOsmolality: (s) => s.serumOsm,
  pra: (s) => s.cvp,
  pms: (s) => s.cvp + 4,
  venousReturn: (s) => s.co,
  filtrationFraction: (s) => s.ff * 100,
  distalNaCl: (s) => s.feNa,
  pulsePressure: (s) => s.pulsePressure,
}

export default function Loops() {
  const { data, error } = useDataset<LoopRecord[]>('loops')
  const [openId, setOpenId] = useState<string | null>(null)
  const state = useSim((s) => s.state)

  if (error) return <Empty>Could not load the feedback-loop dataset: {error}</Empty>
  if (!data) return <Empty>Loading loops…</Empty>

  const open = data.find((l) => l.id === openId) ?? data[0]

  return (
    <div className="flex flex-col gap-3">
      <Panel bodyClass="p-4">
        <h1 className="mb-1.5 text-xl font-semibold tracking-tight text-slate-50">
          The loops that run the circulation
        </h1>
        <p className="max-w-3xl text-[0.88rem] leading-relaxed text-slate-400">
          Almost every arrow you are asked to reproduce on exam day is one of these
          circuits doing its job. Negative loops resist change and stabilise;
          positive loops amplify it, which is why heart failure decompensates. The
          numbers below each node are live from whichever patient is loaded in the
          simulator.
        </p>
      </Panel>

      <div className="flex flex-wrap gap-1.5">
        {data.map((l) => (
          <button
            key={l.id}
            onClick={() => setOpenId(l.id)}
            className={`btn text-[0.76rem] ${open.id === l.id ? 'btn-primary' : ''}`}
          >
            <span
              className={`mr-1 ${l.type === 'positive' ? 'text-rose-400' : 'text-emerald-400'}`}
              aria-hidden
            >
              {l.type === 'positive' ? '↻' : '⊖'}
            </span>
            {shortName(l.name)}
          </button>
        ))}
      </div>

      <LoopView loop={open} state={state} />
    </div>
  )
}

function LoopView({
  loop,
  state,
}: {
  loop: LoopRecord
  state: ReturnType<typeof useSim.getState>['state']
}) {
  const layout = useMemo(() => {
    const n = loop.nodes.length
    const rx = 240
    const ry = 132
    return loop.nodes.map((id, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2
      return { id, x: 300 + rx * Math.cos(a), y: 175 + ry * Math.sin(a) }
    })
  }, [loop])

  const pos = new Map(layout.map((l) => [l.id, l]))

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Panel
        title={loop.name}
        aside={
          <span className={loop.type === 'positive' ? 'text-rose-400' : 'text-emerald-400'}>
            {loop.type} feedback{loop.timescale ? ` · ${loop.timescale}` : ''}
          </span>
        }
        bodyClass="p-2"
      >
        <svg viewBox="0 0 600 350" className="w-full" role="img" aria-label={`${loop.name} causal diagram`}>
          <defs>
            <marker id="arrow-pos" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="#34d399" />
            </marker>
            <marker id="arrow-neg" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="#fb7185" />
            </marker>
          </defs>

          {loop.edges.map((e, i) => {
            const a = pos.get(e.from)
            const b = pos.get(e.to)
            if (!a || !b) return null
            const dx = b.x - a.x
            const dy = b.y - a.y
            const len = Math.hypot(dx, dy) || 1
            const ux = dx / len
            const uy = dy / len
            const pad = 40
            const x1 = a.x + ux * pad
            const y1 = a.y + uy * pad
            const x2 = b.x - ux * pad
            const y2 = b.y - uy * pad
            const mx = (x1 + x2) / 2 - uy * 22
            const my = (y1 + y2) / 2 + ux * 22
            return (
              <g key={i}>
                <title>{e.label}</title>
                <path
                  d={`M${x1},${y1} Q${mx},${my} ${x2},${y2}`}
                  fill="none"
                  stroke={e.sign === '+' ? '#34d399' : '#fb7185'}
                  strokeWidth={1.6}
                  opacity={0.75}
                  markerEnd={`url(#${e.sign === '+' ? 'arrow-pos' : 'arrow-neg'})`}
                />
                <text
                  x={mx}
                  y={my}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={700}
                  fill={e.sign === '+' ? '#34d399' : '#fb7185'}
                >
                  {e.sign}
                </text>
              </g>
            )
          })}

          {layout.map((n) => {
            const getter = NODE_VALUE[n.id]
            const value = getter ? getter(state) : null
            return (
              <g key={n.id}>
                <circle cx={n.x} cy={n.y} r={36} fill="#16203a" stroke="#33456e" strokeWidth={1.5} />
                <text
                  x={n.x}
                  y={value !== null ? n.y - 4 : n.y + 3}
                  textAnchor="middle"
                  fontSize={9}
                  fill="#cbd5e1"
                >
                  {abbreviate(n.id)}
                </text>
                {value !== null && (
                  <text
                    x={n.x}
                    y={n.y + 10}
                    textAnchor="middle"
                    fontSize={10}
                    fill="#7dd3fc"
                    className="tnum"
                  >
                    {value.toFixed(value > 50 ? 0 : 2)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
        <p className="px-2 pb-1 text-[0.7rem] text-slate-500">
          Hover an arrow to read the mechanism behind it. Green is a positive
          influence, red a negative one; a loop with an odd number of negative
          arrows is self-correcting.
        </p>
      </Panel>

      <Panel title="What this loop does" bodyClass="scroll-thin overflow-y-auto p-3">
        {loop.clinicalRelevance && (
          <p className="mb-3 text-[0.86rem] leading-relaxed text-slate-300">
            {loop.clinicalRelevance}
          </p>
        )}
        {loop.whenItGoesWrong && (
          <div className="mb-3 rounded-lg border border-amber-900/50 bg-amber-950/20 p-2.5">
            <div className="panel-title mb-1 text-amber-500/90">When it goes wrong</div>
            <p className="text-[0.83rem] leading-relaxed text-amber-100/80">
              {loop.whenItGoesWrong}
            </p>
          </div>
        )}
        <div className="panel-title mb-1.5">Step by step</div>
        <ol className="flex flex-col gap-2">
          {loop.edges.map((e, i) => (
            <li key={i} className="flex gap-2 text-[0.8rem] leading-relaxed">
              <span
                className={`mt-0.5 shrink-0 font-bold ${
                  e.sign === '+' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {e.sign}
              </span>
              <span>
                <span className="text-slate-200">
                  {abbreviate(e.from)} → {abbreviate(e.to)}
                </span>
                <span className="block text-slate-400">{e.label}</span>
              </span>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  )
}

function abbreviate(id: string) {
  const map: Record<string, string> = {
    map: 'MAP',
    co: 'CO',
    hr: 'HR',
    sv: 'SV',
    svr: 'SVR',
    gfr: 'GFR',
    rbf: 'RBF',
    adh: 'ADH',
    anp: 'ANP',
    pra: 'RA press.',
    pms: 'Pms',
    angiotensinII: 'Ang II',
    reninActivity: 'Renin',
    sympatheticTone: 'Sympath.',
    bloodVolume: 'Blood vol.',
    ecfVolume: 'ECF vol.',
    venousReturn: 'Ven. return',
    filtrationFraction: 'FF',
    plasmaOsmolality: 'Plasma osm',
    distalNaCl: 'Distal NaCl',
    urineOutput: 'Urine',
    natriuresis: 'Na excretion',
    venousTone: 'Venous tone',
    serumNa: 'Serum Na',
    serumK: 'Serum K',
    pulsePressure: 'Pulse press.',
  }
  return map[id] ?? id.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
}

function shortName(name: string) {
  return name.replace(/\s*\(.*?\)/g, '').replace(/\s+/g, ' ').trim()
}
