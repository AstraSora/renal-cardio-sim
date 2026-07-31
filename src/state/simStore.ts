import { create } from 'zustand'
import { defaultParams } from '../engine/constants'
import { equilibrate, healthyBaseline, step } from '../engine/model'
import type { Params, SimState } from '../engine/types'
import { applyPrescriptions, type ActivePrescription } from '../data/prescribing'
import { SCENARIO_BY_ID, SCENARIOS, type Scenario } from '../data/scenarios'

/** Simulated minutes advanced per real second, per speed setting. */
export const SPEEDS = [
  { label: 'Real time', perSecond: 1 / 60 },
  { label: '1 min/s', perSecond: 1 },
  { label: '10 min/s', perSecond: 10 },
  { label: '1 h/s', perSecond: 60 },
  { label: '6 h/s', perSecond: 360 },
] as const

export interface TrendPoint {
  t: number
  map: number
  hr: number
  co: number
  cvp: number
  pcwp: number
  gfr: number
  urineOutput: number
  serumK: number
  serumNa: number
  creatinine: number
  renin: number
  aldo: number
  adh: number
  anp: number
  sympathetic: number
  ef: number
  bnp: number
  feNa: number
  ecfWater: number
  svr: number
}

const trendOf = (s: SimState): TrendPoint => ({
  t: s.t,
  map: s.map,
  hr: s.hr,
  co: s.co,
  cvp: s.cvp,
  pcwp: s.pcwp,
  gfr: s.gfr * 1000,
  urineOutput: s.urineOutput,
  serumK: s.serumK,
  serumNa: s.serumNa,
  creatinine: s.creatinine,
  renin: s.renin,
  aldo: s.aldo,
  adh: s.adh,
  anp: s.anp,
  sympathetic: s.sympathetic,
  ef: s.ef * 100,
  bnp: s.bnp,
  feNa: s.feNa,
  ecfWater: s.ecfWater,
  svr: s.svr,
})

export interface EventMark {
  t: number
  label: string
  kind: 'drug' | 'scenario' | 'note'
}

const MAX_TREND = 900

interface SimStore {
  state: SimState
  /** The patient's underlying physiology, before any drugs. */
  lesionParams: Params
  scenario: Scenario
  prescriptions: ActivePrescription[]
  trend: TrendPoint[]
  events: EventMark[]
  running: boolean
  speedIndex: number
  /** Snapshot taken when the scenario loaded, for the "vs baseline" columns. */
  baseline: SimState
  /** Frozen comparison point the student can drop manually. */
  marker: SimState | null

  loadScenario: (id: string) => void
  advance: (simMinutes: number) => void
  setRunning: (running: boolean) => void
  setSpeed: (index: number) => void
  prescribe: (id: string, dose: number, doseLabel: string) => void
  unprescribe: (id: string) => void
  setMarker: () => void
  clearMarker: () => void
  reset: () => void
}

function buildScenario(scenario: Scenario) {
  const lesionParams = defaultParams()
  scenario.lesion(lesionParams)

  // Start every patient from a settled healthy person so the lesion is the only
  // difference, then let the lesion express itself over its natural time course.
  let s = healthyBaseline()
  if (scenario.bolus) s = scenario.bolus(s)
  if (scenario.settleMinutes > 0) {
    s = equilibrate(lesionParams, scenario.settleMinutes, s)
  } else if (scenario.bolus) {
    s = step(s, lesionParams, 1)
  }
  s = { ...s, t: 0 }
  return { lesionParams, state: s }
}

export const useSim = create<SimStore>((set, get) => ({
  ...(() => {
    const scenario = SCENARIOS[0]
    const { lesionParams, state } = buildScenario(scenario)
    return {
      state,
      lesionParams,
      scenario,
      baseline: state,
    }
  })(),
  prescriptions: [],
  trend: [],
  events: [],
  running: true,
  speedIndex: 2,
  marker: null,

  loadScenario: (id) => {
    const scenario = SCENARIO_BY_ID.get(id) ?? SCENARIOS[0]
    const { lesionParams, state } = buildScenario(scenario)
    set({
      scenario,
      lesionParams,
      state,
      baseline: state,
      prescriptions: [],
      trend: [trendOf(state)],
      events: [{ t: 0, label: scenario.name, kind: 'scenario' as const }],
      marker: null,
    })
  },

  advance: (simMinutes) => {
    const { state, lesionParams, prescriptions, trend } = get()
    const params = applyPrescriptions(lesionParams, prescriptions, state.t)
    const next = step(state, params, simMinutes)
    const nextTrend =
      trend.length === 0 || next.t - trend[trend.length - 1].t >= 0.25
        ? [...trend, trendOf(next)].slice(-MAX_TREND)
        : trend
    set({ state: next, trend: nextTrend })
  },

  setRunning: (running) => set({ running }),
  setSpeed: (speedIndex) => set({ speedIndex }),

  prescribe: (id, dose, doseLabel) => {
    const { prescriptions, state, events } = get()
    const without = prescriptions.filter((p) => p.id !== id)
    set({
      prescriptions: [...without, { id, dose, doseLabel, startedAt: state.t }],
      events: [...events, { t: state.t, label: `${id} ${doseLabel}`, kind: 'drug' as const }].slice(-40),
    })
  },

  unprescribe: (id) => {
    const { prescriptions, state, events } = get()
    set({
      prescriptions: prescriptions.filter((p) => p.id !== id),
      events: [...events, { t: state.t, label: `stop ${id}`, kind: 'drug' as const }].slice(-40),
    })
  },

  setMarker: () => set({ marker: get().state }),
  clearMarker: () => set({ marker: null }),

  reset: () => get().loadScenario(get().scenario.id),
}))

/** Effective parameters right now, including drug effects — for the mechanism panels. */
export function currentParams(): Params {
  const { lesionParams, prescriptions, state } = useSim.getState()
  return applyPrescriptions(lesionParams, prescriptions, state.t)
}
