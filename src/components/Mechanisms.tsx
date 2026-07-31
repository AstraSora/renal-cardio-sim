import { useMemo } from 'react'
import { guytonCurves, nephronState, pvLoop } from '../engine/analysis'
import type { Params, SimState } from '../engine/types'
import { XYPlot } from '../ui/Chart'
import { LevelBar, Panel } from '../ui/primitives'

const CARDIAC = '#e66767'
const VENOUS = '#3987e5'
const RENAL = '#199e70'
const HORMONE = '#c98500'

/* ------------------------------------------------------------------ PV loop */

export function PVLoopPanel({ state }: { state: SimState }) {
  const pv = useMemo(() => pvLoop(state), [state.edv, state.esv, state.systolic, state.diastolic, state.pcwp])
  const xMax = Math.max(240, Math.ceil((pv.edvMl * 1.25) / 20) * 20)
  const yMax = Math.max(160, Math.ceil((pv.sys * 1.15) / 20) * 20)

  return (
    <Panel
      title="Pressure–volume loop"
      aside={`SV ${((pv.edvMl - pv.esvMl) || 0).toFixed(0)} mL`}
      bodyClass="p-2"
    >
      <XYPlot
        xDomain={[0, xMax]}
        yDomain={[0, yMax]}
        xLabel="LV volume (mL)"
        yLabel="LV pressure (mmHg)"
        height={230}
      >
        {({ sx, sy }) => (
          <>
            {/* End-systolic relation — its slope is contractility */}
            <line
              x1={sx(pv.espvr[0].v)}
              y1={sy(pv.espvr[0].p)}
              x2={sx(pv.espvr[1].v)}
              y2={sy(Math.min(pv.espvr[1].p, yMax))}
              stroke={CARDIAC}
              strokeWidth={1.5}
              opacity={0.5}
            />
            <text x={sx(pv.esvMl) + 4} y={sy(pv.sys) - 6} fontSize={8} fill={CARDIAC} opacity={0.9}>
              ESPVR
            </text>

            {/* End-diastolic relation — its position is compliance */}
            <path
              d={pv.edpvr.map((p, i) => `${i ? 'L' : 'M'}${sx(p.v)},${sy(Math.min(p.p, yMax))}`).join(' ')}
              fill="none"
              stroke={VENOUS}
              strokeWidth={1.5}
              opacity={0.5}
            />
            <text
              x={sx(pv.edpvr[pv.edpvr.length - 1].v) - 26}
              y={sy(Math.min(pv.edpvr[pv.edpvr.length - 1].p, yMax)) - 5}
              fontSize={8}
              fill={VENOUS}
              opacity={0.9}
            >
              EDPVR
            </text>

            <path
              d={pv.loop.map((p, i) => `${i ? 'L' : 'M'}${sx(p.v)},${sy(Math.min(p.p, yMax))}`).join(' ') + ' Z'}
              fill={CARDIAC}
              fillOpacity={0.1}
              stroke={CARDIAC}
              strokeWidth={2}
              strokeLinejoin="round"
            />

            {/* All four valve events — the corners students are asked to name */}
            <Corner sx={sx} sy={sy} v={pv.edvMl} p={pv.edp} label="MV closes" color={CARDIAC} dx={6} />
            <Corner sx={sx} sy={sy} v={pv.edvMl} p={pv.dia} label="AV opens" color={CARDIAC} dx={6} />
            <Corner
              sx={sx}
              sy={sy}
              v={pv.esvMl}
              p={pv.endSystolicP}
              label="AV closes"
              color={CARDIAC}
              dx={-52}
            />
            <Corner sx={sx} sy={sy} v={pv.esvMl} p={pv.edp} label="MV opens" color={CARDIAC} dx={-52} />
          </>
        )}
      </XYPlot>
      <p className="px-2 pb-1 text-[0.7rem] leading-snug text-slate-500">
        Width is stroke volume, area is stroke work. Contractility rotates the
        ESPVR; a stiff ventricle lifts the EDPVR; afterload raises the top-left
        corner and narrows the loop.
      </p>
    </Panel>
  )
}

function Corner({
  sx,
  sy,
  v,
  p,
  label,
  color,
  dx = 6,
}: {
  sx: (x: number) => number
  sy: (y: number) => number
  v: number
  p: number
  label: string
  color: string
  dx?: number
}) {
  return (
    <g>
      <circle cx={sx(v)} cy={sy(p)} r={3.5} fill={color} stroke="#0e1526" strokeWidth={2} />
      <text x={sx(v) + dx} y={sy(p) + 3} fontSize={7.5} fill="#94a3b8">
        {label}
      </text>
    </g>
  )
}

/* ------------------------------------------------------------- Guyton curves */

export function GuytonPanel({ state, params }: { state: SimState; params: Params }) {
  const g = useMemo(() => guytonCurves(state, params), [state, params])
  // Frame the plot around the operating point. Fitting the whole venous return
  // line instead would work, but in volume overload its left arm reaches many
  // times cardiac output and flattens everything else into the baseline. The
  // line is drawn only where it is inside the frame, so it leaves the top edge
  // as a line rather than turning into a false plateau.
  const yMax = Math.min(Math.max(Math.ceil(state.co * 2.4), 8), 24)
  const xMax = Math.max(20, Math.ceil(g.pms + 4))
  const nearRightEdge = g.operating.pra > xMax * 0.55

  return (
    <Panel title="Cardiac output & venous return" aside={`Pms ${g.pms.toFixed(1)} mmHg`} bodyClass="p-2">
      <XYPlot
        xDomain={[-4, xMax]}
        yDomain={[0, yMax]}
        xLabel="Right atrial pressure (mmHg)"
        yLabel="Flow (L/min)"
        height={230}
      >
        {({ sx, sy }) => (
          <>
            <path
              d={g.cardiac
                .filter((c) => c.co <= yMax * 1.4)
                .map((c, i) => `${i ? 'L' : 'M'}${sx(c.pra)},${sy(Math.min(c.co, yMax))}`)
                .join(' ')}
              fill="none"
              stroke={CARDIAC}
              strokeWidth={2}
            />
            <path
              d={g.venousReturn
                .filter((c) => c.co <= yMax)
                .map((c, i) => `${i ? 'L' : 'M'}${sx(c.pra)},${sy(c.co)}`)
                .join(' ')}
              fill="none"
              stroke={VENOUS}
              strokeWidth={2}
            />

            {/* Direct labels — identity never rests on colour alone. Each sits
                on its own curve, so they cannot collide with one another. */}
            <text
              x={sx(xMax * 0.62)}
              y={sy(Math.min(g.cardiac[Math.round((xMax * 0.62 + 4) / 0.5)]?.co ?? state.co, yMax)) - 7}
              fontSize={8.5}
              fill={CARDIAC}
            >
              cardiac function
            </text>
            {(() => {
              const onScreen = g.venousReturn.filter((c) => c.co <= yMax * 0.92)[0]
              return onScreen ? (
                <text x={sx(onScreen.pra) + 5} y={sy(onScreen.co) + 11} fontSize={8.5} fill={VENOUS}>
                  venous return
                </text>
              ) : null
            })()}

            {/* Venous return is zero at the mean systemic filling pressure —
                the x-intercept is a quantity, not just a crossing. */}
            <line
              x1={sx(g.pms)}
              x2={sx(g.pms)}
              y1={sy(0)}
              y2={sy(yMax * 0.11)}
              stroke={VENOUS}
              strokeWidth={1}
              strokeOpacity={0.6}
            />
            <text x={sx(g.pms)} y={sy(yMax * 0.11) - 4} textAnchor="middle" fontSize={8} fill={VENOUS}>
              Pms
            </text>

            <circle
              cx={sx(g.operating.pra)}
              cy={sy(Math.min(g.operating.co, yMax))}
              r={5}
              fill="#f8fafc"
              stroke="#0e1526"
              strokeWidth={2}
            />
            {/* Below the point, while the curve label sits above its own curve —
                so the two can never overlap wherever the operating point lands. */}
            <text
              x={sx(g.operating.pra) + (nearRightEdge ? -9 : 9)}
              y={sy(Math.min(g.operating.co, yMax)) + 15}
              textAnchor={nearRightEdge ? 'end' : 'start'}
              fontSize={8.5}
              fill="#e2e8f0"
              className="tnum"
            >
              {g.operating.co.toFixed(2)} L/min @ {g.operating.pra.toFixed(1)}
            </text>
          </>
        )}
      </XYPlot>
      <p className="px-2 pb-1 text-[0.7rem] leading-snug text-slate-500">
        The circulation can only sit where the two curves cross. Volume and
        venous tone slide the venous return line sideways; inotropes and
        afterload rotate the cardiac function curve.
      </p>
    </Panel>
  )
}

/* ---------------------------------------------------------------- Nephron */

export function NephronPanel({ state, params }: { state: SimState; params: Params }) {
  const n = useMemo(() => nephronState(state, params), [state, params])

  return (
    <Panel
      title="Nephron — sodium handling"
      aside={`FE Na ${n.feNa.toFixed(2)}%`}
      bodyClass="flex flex-col gap-2 p-3"
    >
      <div className="flex items-baseline justify-between text-[0.7rem] text-slate-500">
        <span>
          Filtered{' '}
          <span className="tnum text-slate-300">{Math.round(n.filteredNa).toLocaleString()}</span>{' '}
          mEq/day
        </span>
        <span>
          Excreted <span className="tnum text-slate-300">{Math.round(n.unaV)}</span> mEq/day
        </span>
      </div>

      {n.segments.map((seg) => {
        const pct = seg.reabsorbed * 100
        const normalPct = seg.normalReabsorbed * 100
        const suppressed = seg.blocked > 0.02
        return (
          <div key={seg.id} className="flex flex-col gap-1">
            <div className="flex items-baseline gap-2">
              <span className="w-9 shrink-0 text-[0.72rem] font-semibold text-slate-300">
                {seg.short}
              </span>
              <span className="truncate text-[0.68rem] text-slate-500" title={seg.transporter}>
                {seg.transporter}
              </span>
              <span className="tnum ml-auto shrink-0 text-[0.72rem] text-slate-300">
                {pct.toFixed(1)}%
              </span>
            </div>
            <div className="relative h-3 overflow-hidden rounded bg-ink-700">
              <div
                className="h-full transition-[width] duration-500"
                style={{
                  width: `${Math.min(pct, 100)}%`,
                  background: suppressed ? '#c98500' : RENAL,
                }}
              />
              {/* Hairline showing normal reabsorption for this segment */}
              <div
                className="absolute top-0 h-full w-px bg-slate-200/70"
                style={{ left: `${Math.min(normalPct, 100)}%` }}
                title={`Normal ${normalPct.toFixed(1)}%`}
              />
            </div>
            {suppressed && (
              <div className="text-[0.65rem] text-amber-400/90">
                blocked {(seg.blocked * 100).toFixed(0)}% — {seg.drugs.join(', ')}
              </div>
            )}
          </div>
        )
      })}

      <p className="text-[0.68rem] leading-snug text-slate-500">
        Tick marks are the normal fraction reabsorbed by each segment. A diuretic
        acting upstream delivers more sodium downstream, which is why blocking one
        segment recruits the next — and why potassium goes with it.
      </p>
    </Panel>
  )
}

/* -------------------------------------------------------------- Neurohumoral */

export function HormonePanel({ state }: { state: SimState }) {
  return (
    <Panel title="Neurohumoral state" aside="× normal" bodyClass="flex flex-col gap-2 p-3">
      <LevelBar
        label="Sympathetic"
        value={state.sympathetic}
        color="#9085e9"
        hint="Arterial baroreflex plus arterial underfilling. Drives HR, contractility, vascular tone and renin."
      />
      <LevelBar
        label="Renin"
        value={state.renin}
        max={6}
        color={HORMONE}
        hint="Released for low renal perfusion pressure, β1 stimulation, and low NaCl at the macula densa."
      />
      <LevelBar
        label="Angiotensin II"
        value={state.angII}
        max={6}
        color={HORMONE}
        hint="Vasoconstrictor, efferent arteriolar bias, proximal Na reabsorption, aldosterone release, thirst."
      />
      <LevelBar
        label="Aldosterone"
        value={state.aldo}
        max={6}
        color={HORMONE}
        hint="ENaC and ROMK insertion in the principal cell: sodium in, potassium and protons out."
      />
      <LevelBar
        label="ADH"
        value={state.adh}
        max={6}
        color="#3987e5"
        hint="Osmotic drive plus a non-osmotic baroreceptor drive. V2 receptors insert aquaporin-2."
      />
      <LevelBar
        label="ANP / BNP"
        value={state.anp}
        max={8}
        color={RENAL}
        hint="Released on atrial and ventricular stretch. Vasodilates, promotes natriuresis, opposes RAAS."
      />
      <p className="text-[0.68rem] leading-snug text-slate-500">
        The tick is the normal resting level. In heart failure these move in
        opposite directions at once — a high ANP that the activated RAAS
        overrides.
      </p>
    </Panel>
  )
}
