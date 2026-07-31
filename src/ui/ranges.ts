import type { SimState } from '../engine/types'

/**
 * Reference ranges used to flag values in the UI. These are the standard adult
 * ranges a Step 1 student is expected to know; where sources differ slightly the
 * commonly-taught figure is used.
 */
export interface Metric {
  key: string
  label: string
  unit: string
  low: number
  high: number
  /** Decimal places for display. */
  dp: number
  system: 'cardiac' | 'renal' | 'hormone' | 'neuro' | 'lung'
  get: (s: SimState) => number
  /** Short explanation shown on hover — what this number actually means. */
  note?: string
}

export const METRICS: Metric[] = [
  {
    key: 'map',
    label: 'MAP',
    unit: 'mmHg',
    low: 70,
    high: 105,
    dp: 0,
    system: 'cardiac',
    get: (s) => s.map,
    note: 'Mean arterial pressure = CO × SVR (+ venous pressure). The perfusion pressure every organ actually sees.',
  },
  {
    key: 'hr',
    label: 'HR',
    unit: 'bpm',
    low: 60,
    high: 100,
    dp: 0,
    system: 'cardiac',
    get: (s) => s.hr,
    note: 'Sinus rate after autonomic modulation, funny-current block and AV-nodal effects.',
  },
  {
    key: 'co',
    label: 'Cardiac output',
    unit: 'L/min',
    low: 4,
    high: 8,
    dp: 2,
    system: 'cardiac',
    get: (s) => s.co,
    note: 'HR × stroke volume. At steady state it also equals venous return.',
  },
  {
    key: 'ci',
    label: 'Cardiac index',
    unit: 'L/min/m²',
    low: 2.5,
    high: 4,
    dp: 2,
    system: 'cardiac',
    get: (s) => s.ci,
    note: 'Cardiac output per square metre of body surface area. Below 2.2 defines cardiogenic shock.',
  },
  {
    key: 'sv',
    label: 'Stroke volume',
    unit: 'mL',
    low: 60,
    high: 100,
    dp: 0,
    system: 'cardiac',
    get: (s) => s.svLeft * 1000,
    note: 'End-diastolic minus end-systolic volume. Set by preload, afterload and contractility.',
  },
  {
    key: 'ef',
    label: 'Ejection fraction',
    unit: '%',
    low: 55,
    high: 70,
    dp: 0,
    system: 'cardiac',
    get: (s) => s.ef * 100,
    note: 'Stroke volume ÷ end-diastolic volume. Normal in HFpEF — which is why it cannot be your only measure of failure.',
  },
  {
    key: 'cvp',
    label: 'CVP',
    unit: 'mmHg',
    low: 1,
    high: 8,
    dp: 1,
    system: 'cardiac',
    get: (s) => s.cvp,
    note: 'Right atrial pressure — right-sided preload. Raised in right heart failure, tamponade and volume overload.',
  },
  {
    key: 'pcwp',
    label: 'PCWP',
    unit: 'mmHg',
    low: 6,
    high: 12,
    dp: 1,
    system: 'lung',
    get: (s) => s.pcwp,
    note: 'Wedge pressure ≈ left atrial pressure — left-sided preload. Above ~18 mmHg fluid starts entering the lung interstitium.',
  },
  {
    key: 'svr',
    label: 'SVR',
    unit: 'PRU',
    low: 12,
    high: 22,
    dp: 1,
    system: 'cardiac',
    get: (s) => s.svr,
    note: 'Systemic vascular resistance in mmHg/(L/min). Afterload for the left ventricle.',
  },
  {
    key: 'gfr',
    label: 'GFR',
    unit: 'mL/min',
    low: 90,
    high: 140,
    dp: 0,
    system: 'renal',
    get: (s) => s.gfr * 1000,
    note: 'Set by glomerular Starling forces: Kf × (Pgc − P_Bowman − π). Not simply by blood pressure.',
  },
  {
    key: 'rbf',
    label: 'Renal blood flow',
    unit: 'mL/min',
    low: 900,
    high: 1300,
    dp: 0,
    system: 'renal',
    get: (s) => s.rbf * 1000,
    note: 'About 20–25% of cardiac output. Autoregulated between roughly 80 and 180 mmHg.',
  },
  {
    key: 'ff',
    label: 'Filtration fraction',
    unit: '%',
    low: 17,
    high: 23,
    dp: 1,
    system: 'renal',
    get: (s) => s.ff * 100,
    note: 'GFR ÷ renal plasma flow. Rises when the efferent arteriole constricts — the angiotensin II signature.',
  },
  {
    key: 'feNa',
    label: 'FE Na',
    unit: '%',
    low: 0.3,
    high: 1,
    dp: 2,
    system: 'renal',
    get: (s) => s.feNa,
    note: 'Fraction of filtered sodium excreted. Below 1% suggests prerenal; above 2% suggests tubular injury.',
  },
  {
    key: 'urine',
    label: 'Urine output',
    unit: 'L/day',
    low: 0.8,
    high: 2.5,
    dp: 2,
    system: 'renal',
    get: (s) => s.urineOutput,
  },
  {
    key: 'urineOsm',
    label: 'Urine osmolality',
    unit: 'mOsm/kg',
    low: 300,
    high: 900,
    dp: 0,
    system: 'renal',
    get: (s) => s.urineOsm,
    note: 'Maximally concentrated ≈ 1200, maximally dilute ≈ 50. Loop diuretics force it toward isotonic.',
  },
  {
    key: 'serumNa',
    label: 'Sodium',
    unit: 'mEq/L',
    low: 135,
    high: 145,
    dp: 1,
    system: 'renal',
    get: (s) => s.serumNa,
    note: 'A water problem, not a salt problem: it is total body sodium divided by total body water.',
  },
  {
    key: 'serumK',
    label: 'Potassium',
    unit: 'mEq/L',
    low: 3.5,
    high: 5,
    dp: 2,
    system: 'renal',
    get: (s) => s.serumK,
    note: 'Set by aldosterone, distal tubular flow and transcellular shifts.',
  },
  {
    key: 'hco3',
    label: 'Bicarbonate',
    unit: 'mEq/L',
    low: 22,
    high: 28,
    dp: 1,
    system: 'renal',
    get: (s) => s.hco3,
  },
  {
    key: 'creatinine',
    label: 'Creatinine',
    unit: 'mg/dL',
    low: 0.6,
    high: 1.3,
    dp: 2,
    system: 'renal',
    get: (s) => s.creatinine,
    note: 'Lags GFR by a day or more — a normal creatinine does not mean a normal GFR right now.',
  },
  {
    key: 'bun',
    label: 'BUN',
    unit: 'mg/dL',
    low: 7,
    high: 20,
    dp: 0,
    system: 'renal',
    get: (s) => s.bun,
  },
  {
    key: 'bunCr',
    label: 'BUN : Cr',
    unit: '',
    low: 10,
    high: 20,
    dp: 0,
    system: 'renal',
    get: (s) => s.bunCrRatio,
    note: 'Above 20:1 suggests a prerenal state — urea is reabsorbed with water when tubular flow is slow.',
  },
  {
    key: 'ph',
    label: 'pH',
    unit: '',
    low: 7.35,
    high: 7.45,
    dp: 3,
    system: 'renal',
    get: (s) => s.ph,
  },
  {
    key: 'pco2',
    label: 'pCO₂',
    unit: 'mmHg',
    low: 35,
    high: 45,
    dp: 0,
    system: 'lung',
    get: (s) => s.pco2,
  },
  {
    key: 'bnp',
    label: 'BNP',
    unit: 'pg/mL',
    low: 0,
    high: 100,
    dp: 0,
    system: 'hormone',
    get: (s) => s.bnp,
    note: 'Released on myocardial stretch. Neprilysin inhibition raises measured BNP while lowering NT-proBNP.',
  },
  {
    key: 'qtc',
    label: 'QTc',
    unit: 'ms',
    low: 350,
    high: 450,
    dp: 0,
    system: 'cardiac',
    get: (s) => s.qtc,
  },
  {
    key: 'pr',
    label: 'PR interval',
    unit: 'ms',
    low: 120,
    high: 200,
    dp: 0,
    system: 'cardiac',
    get: (s) => s.prInterval,
  },
  {
    key: 'qrs',
    label: 'QRS',
    unit: 'ms',
    low: 70,
    high: 110,
    dp: 0,
    system: 'cardiac',
    get: (s) => s.qrsDuration,
  },
]

export const METRIC_BY_KEY = new Map(METRICS.map((m) => [m.key, m]))

export type Flag = 'low' | 'normal' | 'high' | 'critical-low' | 'critical-high'

export function flagOf(m: Metric, value: number): Flag {
  const span = m.high - m.low
  if (value < m.low - span * 0.6) return 'critical-low'
  if (value > m.high + span * 0.6) return 'critical-high'
  if (value < m.low) return 'low'
  if (value > m.high) return 'high'
  return 'normal'
}

export const FLAG_CLASS: Record<Flag, string> = {
  normal: 'text-slate-100',
  low: 'text-sky-300',
  high: 'text-amber-300',
  'critical-low': 'text-sky-400',
  'critical-high': 'text-rose-400',
}

export const FLAG_ARROW: Record<Flag, string> = {
  normal: '',
  low: '↓',
  high: '↑',
  'critical-low': '↓↓',
  'critical-high': '↑↑',
}

/**
 * Data-mark colours, validated against the #0e1526 chart surface for lightness
 * band, chroma floor, CVD separation and contrast. Order matters: it is the
 * ordering that keeps adjacent pairs separable, so do not reshuffle it.
 * Colour never carries identity alone — every series is direct-labelled.
 */
export const SYSTEM_COLOR: Record<Metric['system'], string> = {
  lung: '#3987e5',
  cardiac: '#e66767',
  renal: '#199e70',
  hormone: '#c98500',
  neuro: '#9085e9',
}

/** Fixed slot order for any chart that plots more than one series. */
export const SERIES_COLORS = ['#3987e5', '#e66767', '#199e70', '#c98500', '#9085e9']

/** Human-readable simulated clock, e.g. "2 d 04:15". */
export function formatSimTime(minutes: number): string {
  const total = Math.max(0, Math.floor(minutes))
  const d = Math.floor(total / 1440)
  const h = Math.floor((total % 1440) / 60)
  const m = total % 60
  const hhmm = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  return d > 0 ? `${d} d ${hhmm}` : hhmm
}
