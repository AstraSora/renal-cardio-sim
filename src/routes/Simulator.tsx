import { useEffect, useMemo, useRef, useState } from 'react'
import { GuytonPanel, HormonePanel, NephronPanel, PVLoopPanel } from '../components/Mechanisms'
import { DrugTray } from '../components/DrugTray'
import { SCENARIOS } from '../data/scenarios'
import { applyPrescriptions } from '../data/prescribing'
import { SPEEDS, useSim } from '../state/simStore'
import { LineChart } from '../ui/Chart'
import { Panel, Stat } from '../ui/primitives'
import { METRIC_BY_KEY, SYSTEM_COLOR, flagOf, formatSimTime } from '../ui/ranges'
import type { TrendPoint } from '../state/simStore'

const MONITOR_KEYS = ['map', 'hr', 'co', 'ci', 'ef', 'cvp', 'pcwp', 'svr']
const RENAL_KEYS = ['gfr', 'rbf', 'ff', 'feNa', 'urine', 'urineOsm']
const LAB_KEYS = ['serumNa', 'serumK', 'hco3', 'ph', 'creatinine', 'bun', 'bunCr', 'bnp']

const TREND_OPTIONS: { key: keyof TrendPoint; metricKey: string }[] = [
  { key: 'map', metricKey: 'map' },
  { key: 'co', metricKey: 'co' },
  { key: 'hr', metricKey: 'hr' },
  { key: 'pcwp', metricKey: 'pcwp' },
  { key: 'cvp', metricKey: 'cvp' },
  { key: 'gfr', metricKey: 'gfr' },
  { key: 'urineOutput', metricKey: 'urine' },
  { key: 'serumK', metricKey: 'serumK' },
  { key: 'serumNa', metricKey: 'serumNa' },
  { key: 'creatinine', metricKey: 'creatinine' },
  { key: 'feNa', metricKey: 'feNa' },
  { key: 'bnp', metricKey: 'bnp' },
]

export default function Simulator() {
  const state = useSim((s) => s.state)
  const scenario = useSim((s) => s.scenario)
  const baseline = useSim((s) => s.baseline)
  const marker = useSim((s) => s.marker)
  const trend = useSim((s) => s.trend)
  const running = useSim((s) => s.running)
  const speedIndex = useSim((s) => s.speedIndex)
  const lesionParams = useSim((s) => s.lesionParams)
  const prescriptions = useSim((s) => s.prescriptions)

  const advance = useSim((s) => s.advance)
  const setRunning = useSim((s) => s.setRunning)
  const setSpeed = useSim((s) => s.setSpeed)
  const loadScenario = useSim((s) => s.loadScenario)
  const setMarker = useSim((s) => s.setMarker)
  const clearMarker = useSim((s) => s.clearMarker)
  const reset = useSim((s) => s.reset)

  const [tab, setTab] = useState<'mechanism' | 'trends'>('mechanism')
  const [chosenTrends, setChosenTrends] = useState<string[]>(['map', 'co', 'gfr', 'serumK'])

  // Animation loop. Wall-clock delta is capped so a backgrounded tab does not
  // fast-forward the patient by an hour when it regains focus.
  const raf = useRef<number>(0)
  const last = useRef<number>(performance.now())
  useEffect(() => {
    if (!running) {
      last.current = performance.now()
      return
    }
    const tick = (now: number) => {
      const dtSec = Math.min((now - last.current) / 1000, 0.25)
      last.current = now
      advance(dtSec * SPEEDS[speedIndex].perSecond)
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [running, speedIndex, advance])

  const params = useMemo(
    () => applyPrescriptions(lesionParams, prescriptions, state.t),
    [lesionParams, prescriptions, state.t],
  )

  const compare = marker ?? baseline

  return (
    <div className="flex flex-col gap-3">
      <ScenarioBar
        scenarioId={scenario.id}
        onChange={loadScenario}
        stem={scenario.stem}
        teachingPoint={scenario.teachingPoint}
      />

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-3">
          <Panel
            title="Monitor"
            aside={
              <span className="tnum">
                t + {formatSimTime(state.t)} · {marker ? 'vs marker' : 'vs start'}
              </span>
            }
            bodyClass="p-3"
          >
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 lg:grid-cols-8">
              {MONITOR_KEYS.map((k) => {
                const m = METRIC_BY_KEY.get(k)!
                return (
                  <Stat
                    key={k}
                    metric={m}
                    value={m.get(state)}
                    delta={m.get(state) - m.get(compare)}
                  />
                )
              })}
            </div>
            <div className="mt-3 border-t border-ink-600/50 pt-3">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
                {RENAL_KEYS.map((k) => {
                  const m = METRIC_BY_KEY.get(k)!
                  return (
                    <Stat
                      key={k}
                      metric={m}
                      value={m.get(state)}
                      delta={m.get(state) - m.get(compare)}
                      size="sm"
                    />
                  )
                })}
              </div>
            </div>
            <div className="mt-3 border-t border-ink-600/50 pt-3">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 lg:grid-cols-8">
                {LAB_KEYS.map((k) => {
                  const m = METRIC_BY_KEY.get(k)!
                  return (
                    <Stat
                      key={k}
                      metric={m}
                      value={m.get(state)}
                      delta={m.get(state) - m.get(compare)}
                      size="sm"
                    />
                  )
                })}
              </div>
            </div>
            <Alerts stateT={state.t} />
          </Panel>

          <TimeBar
            running={running}
            speedIndex={speedIndex}
            onRun={setRunning}
            onSpeed={setSpeed}
            onReset={reset}
            hasMarker={marker !== null}
            onMark={setMarker}
            onClearMark={clearMarker}
            t={state.t}
          />

          <div className="flex gap-1.5">
            {(['mechanism', 'trends'] as const).map((t) => (
              <button
                key={t}
                className={`btn text-[0.78rem] capitalize ${tab === t ? 'btn-primary' : ''}`}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>

          {tab === 'mechanism' ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <PVLoopPanel state={state} />
              <GuytonPanel state={state} params={params} />
              <NephronPanel state={state} params={params} />
              <HormonePanel state={state} />
            </div>
          ) : (
            <TrendGrid trend={trend} chosen={chosenTrends} onToggle={setChosenTrends} />
          )}
        </div>

        <div className="flex min-h-[520px] flex-col gap-3 xl:sticky xl:top-16 xl:max-h-[calc(100vh-5rem)]">
          <DrugTray />
        </div>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- sub-views */

function ScenarioBar({
  scenarioId,
  onChange,
  stem,
  teachingPoint,
}: {
  scenarioId: string
  onChange: (id: string) => void
  stem: string
  teachingPoint: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Panel bodyClass="p-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-[0.7rem] font-semibold uppercase tracking-wider text-slate-500">
          Patient
        </label>
        <select
          value={scenarioId}
          onChange={(e) => onChange(e.target.value)}
          className="rounded-lg border border-ink-600 bg-ink-850 px-2.5 py-1.5 text-[0.82rem] text-slate-200"
        >
          {SCENARIOS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <p className="min-w-[240px] flex-1 text-[0.8rem] text-slate-400">{stem}</p>
        <button className="btn text-[0.75rem]" onClick={() => setOpen((o) => !o)}>
          {open ? 'Hide' : 'What am I looking for?'}
        </button>
      </div>
      {open && (
        <p className="mt-2 rounded-lg border border-sky-900/50 bg-sky-950/25 p-2.5 text-[0.82rem] leading-relaxed text-sky-100/90">
          {teachingPoint}
        </p>
      )}
    </Panel>
  )
}

function TimeBar({
  running,
  speedIndex,
  onRun,
  onSpeed,
  onReset,
  hasMarker,
  onMark,
  onClearMark,
  t,
}: {
  running: boolean
  speedIndex: number
  onRun: (v: boolean) => void
  onSpeed: (i: number) => void
  onReset: () => void
  hasMarker: boolean
  onMark: () => void
  onClearMark: () => void
  t: number
}) {
  const advance = useSim((s) => s.advance)
  return (
    <div className="panel flex flex-wrap items-center gap-2 p-2">
      <button className="btn btn-primary w-20" onClick={() => onRun(!running)}>
        {running ? '❚❚ Pause' : '▶ Run'}
      </button>
      <div className="flex gap-1" role="group" aria-label="Simulation speed">
        {SPEEDS.map((s, i) => (
          <button
            key={s.label}
            className={`btn px-2 py-1 text-[0.7rem] ${i === speedIndex ? 'btn-primary' : ''}`}
            onClick={() => onSpeed(i)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <div className="mx-1 h-5 w-px bg-ink-600" />
      <span className="text-[0.68rem] text-slate-500">Skip</span>
      {[
        { label: '1 h', m: 60 },
        { label: '6 h', m: 360 },
        { label: '1 d', m: 1440 },
        { label: '1 wk', m: 10080 },
      ].map((s) => (
        <button key={s.label} className="btn px-2 py-1 text-[0.7rem]" onClick={() => advance(s.m)}>
          {s.label}
        </button>
      ))}
      <div className="mx-1 h-5 w-px bg-ink-600" />
      <button className="btn text-[0.72rem]" onClick={hasMarker ? onClearMark : onMark}>
        {hasMarker ? 'Clear marker' : 'Mark this moment'}
      </button>
      <button className="btn text-[0.72rem]" onClick={onReset}>
        Reset patient
      </button>
      <span className="tnum ml-auto text-[0.75rem] text-slate-400">t + {formatSimTime(t)}</span>
    </div>
  )
}

function Alerts({ stateT }: { stateT: number }) {
  const state = useSim((s) => s.state)
  void stateT
  const alerts: { text: string; tone: string }[] = []

  if (state.lungWater > 1.6)
    alerts.push({ text: 'Pulmonary oedema — wedge pressure above 25 mmHg', tone: 'rose' })
  else if (state.lungWater > 1.15)
    alerts.push({ text: 'Interstitial pulmonary congestion', tone: 'amber' })
  if (state.ci < 2.2)
    alerts.push({ text: 'Cardiac index below 2.2 — shock range', tone: 'rose' })
  if (state.map < 65) alerts.push({ text: 'MAP below 65 — organ perfusion threatened', tone: 'rose' })
  if (state.serumK > 6) alerts.push({ text: 'Severe hyperkalaemia — arrhythmia risk', tone: 'rose' })
  else if (state.serumK < 3) alerts.push({ text: 'Severe hypokalaemia', tone: 'amber' })
  if (state.serumNa < 125) alerts.push({ text: 'Severe hyponatraemia', tone: 'rose' })
  if (state.qtc > 500) alerts.push({ text: 'QTc above 500 ms — torsades risk', tone: 'rose' })
  if (state.peripheralEdema > 0.4) alerts.push({ text: 'Peripheral oedema, raised CVP', tone: 'amber' })
  if (state.creatinine > 2) alerts.push({ text: 'Rising creatinine — acute kidney injury', tone: 'amber' })

  if (alerts.length === 0) return null
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5 border-t border-ink-600/50 pt-3">
      {alerts.map((a) => (
        <li
          key={a.text}
          className={`chip ${a.tone === 'rose' ? 'text-rose-400' : 'text-amber-400'}`}
        >
          <span aria-hidden>{a.tone === 'rose' ? '⚠' : '•'}</span>
          {a.text}
        </li>
      ))}
    </ul>
  )
}

function TrendGrid({
  trend,
  chosen,
  onToggle,
}: {
  trend: TrendPoint[]
  chosen: string[]
  onToggle: (next: string[]) => void
}) {
  return (
    <Panel title="Trends" aside="one measure per plot" bodyClass="p-3">
      <div className="mb-3 flex flex-wrap gap-1">
        {TREND_OPTIONS.map((o) => {
          const m = METRIC_BY_KEY.get(o.metricKey)!
          const on = chosen.includes(o.metricKey)
          return (
            <button
              key={o.metricKey}
              className={`btn px-2 py-0.5 text-[0.7rem] ${on ? 'btn-primary' : ''}`}
              onClick={() =>
                onToggle(
                  on ? chosen.filter((c) => c !== o.metricKey) : [...chosen, o.metricKey],
                )
              }
              aria-pressed={on}
            >
              {m.label}
            </button>
          )
        })}
      </div>

      {chosen.length === 0 ? (
        <p className="py-8 text-center text-[0.8rem] text-slate-600">
          Pick a measure above to plot it.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {chosen.map((key) => {
            const opt = TREND_OPTIONS.find((o) => o.metricKey === key)!
            const m = METRIC_BY_KEY.get(key)!
            const points = trend.map((p) => ({ x: p.t, y: p[opt.key] as number }))
            const latest = points[points.length - 1]?.y ?? 0
            const flag = flagOf(m, latest)
            return (
              <div key={key} className="rounded-lg border border-ink-600/50 bg-ink-850/40 p-2">
                <div className="mb-1 flex items-baseline gap-2">
                  <span className="text-[0.75rem] font-medium text-slate-300">{m.label}</span>
                  <span className="text-[0.65rem] text-slate-600">{m.unit}</span>
                  <span
                    className={`tnum ml-auto text-[0.8rem] font-semibold ${
                      flag === 'normal' ? 'text-slate-200' : 'text-amber-300'
                    }`}
                  >
                    {latest.toFixed(m.dp)}
                  </span>
                </div>
                <LineChart
                  series={[{ label: m.label, color: SYSTEM_COLOR[m.system], points }]}
                  band={{ low: m.low, high: m.high }}
                  dp={m.dp}
                  unit={m.unit}
                  formatX={(x) => `t + ${formatSimTime(x)}`}
                  height={104}
                />
              </div>
            )
          })}
        </div>
      )}
      <p className="mt-2 text-[0.68rem] text-slate-500">
        The shaded band is the normal reference range. Each measure gets its own
        axis on purpose — putting two scales on one plot would imply a
        relationship the data does not contain.
      </p>
    </Panel>
  )
}
