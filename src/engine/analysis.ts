import {
  C_ART,
  C_PA,
  C_PV,
  C_VEN,
  DELIVERED_FRACTION,
  K_PRELOAD_R,
  SV_MAX_R,
  V0_ART,
  V0_PA,
  V0_PV,
} from './constants'
import { clamp, computeEffective, renal } from './model'
import type { Params, SimState } from './types'

/**
 * Derived views of the model used by the teaching figures. These recompute from
 * the engine's own functions rather than approximating, so a curve can never
 * disagree with the numbers on the monitor.
 */

// ---------------------------------------------------------------------------
// Guyton: cardiac function and venous return curves
// ---------------------------------------------------------------------------

export interface GuytonCurves {
  /** Cardiac output the heart can produce at each right atrial pressure. */
  cardiac: { pra: number; co: number }[]
  /** Venous return delivered to the heart at each right atrial pressure. */
  venousReturn: { pra: number; co: number }[]
  /** Where they cross — the actual operating point. */
  operating: { pra: number; co: number }
  /** Mean systemic filling pressure: venous return is zero at this pressure. */
  pms: number
}

export function guytonCurves(s: SimState, p: Params): GuytonCurves {
  const e = computeEffective(p, s, s.sympathetic)

  // Venous return: the Guyton relation VR = (Pms − Pra)/R_vr, where mean systemic
  // filling pressure is the stressed volume divided by total vascular compliance.
  const totalCompliance = C_ART + C_VEN + C_PA + C_PV
  const unstressed = V0_ART + e.v0Ven + V0_PA + V0_PV
  const stressed = Math.max(s.bloodVolume - unstressed, 0)
  const pms = stressed / totalCompliance

  // Resistance to venous return, back-calculated so the curve passes through the
  // model's own operating point rather than through a textbook constant.
  const rvr = clamp((pms - s.cvp) / Math.max(s.co, 0.05), 0.15, 12)

  const venousReturn: { pra: number; co: number }[] = []
  for (let pra = -4; pra <= 26; pra += 0.5) {
    // Below about −2 mmHg the great veins collapse and flow plateaus, which is
    // why the venous return curve flattens rather than rising without limit.
    const flow = pra < -2 ? (pms + 2) / rvr : (pms - pra) / rvr
    venousReturn.push({ pra, co: Math.max(flow, 0) })
  }

  // Cardiac function curve: the output the heart generates as its filling
  // pressure is swept, using the same Frank–Starling relation the simulation
  // runs on. Heart rate, contractility and afterload are held at their current
  // values — moving any of them is what shifts the whole curve.
  const cardiac: { pra: number; co: number }[] = []
  for (let pra = -4; pra <= 26; pra += 0.5) {
    const fPre = Math.max(pra, 0) / (Math.max(pra, 0) + K_PRELOAD_R)
    const co = e.hr * SV_MAX_R * e.inoR * fPre * afterloadTerm(s.paMean, e.inoR)
    cardiac.push({ pra, co: Math.max(co, 0) })
  }

  return {
    cardiac,
    venousReturn,
    operating: { pra: s.cvp, co: s.co },
    pms,
  }
}

const afterloadTerm = (pPulmArt: number, ino: number) =>
  clamp(1 - clamp(0.3 / ino, 0.1, 1.2) * (pPulmArt / 14 - 1), 0.1, 1.7)

// ---------------------------------------------------------------------------
// Pressure–volume loop
// ---------------------------------------------------------------------------

export interface PVLoopPoint {
  v: number
  p: number
}

/**
 * The four phases of the cardiac cycle as a closed loop, plus the two relations
 * that bound it: the end-systolic pressure–volume relation (contractility) and
 * the end-diastolic relation (compliance).
 */
export function pvLoop(s: SimState) {
  const edvMl = s.edv * 1000
  const esvMl = s.esv * 1000
  const edp = Math.max(s.pcwp, 1)
  const dia = s.diastolic
  const sys = s.systolic

  const loop: PVLoopPoint[] = []
  // Filling — along the end-diastolic pressure–volume relation
  for (let i = 0; i <= 12; i++) {
    const f = i / 12
    const v = esvMl + (edvMl - esvMl) * f
    loop.push({ v, p: edpvr(v, edvMl, edp) })
  }
  // Isovolumic contraction
  for (let i = 1; i <= 6; i++) loop.push({ v: edvMl, p: edp + ((dia - edp) * i) / 6 })
  // Ejection — pressure peaks mid-ejection then falls to the dicrotic notch
  for (let i = 1; i <= 14; i++) {
    const f = i / 14
    const v = edvMl - (edvMl - esvMl) * f
    const p = dia + (sys - dia) * Math.sin(Math.PI * Math.min(f * 1.15, 1)) * 0.98
    loop.push({ v, p: Math.max(p, dia * 0.92) })
  }
  // Isovolumic relaxation
  const endEject = loop[loop.length - 1].p
  for (let i = 1; i <= 6; i++) {
    loop.push({ v: esvMl, p: endEject - ((endEject - edpvr(esvMl, edvMl, edp)) * i) / 6 })
  }

  // The end-systolic relation must pass through the loop's own end-systolic
  // corner — the point where the aortic valve shuts. Anchoring it to peak
  // systolic pressure instead would draw a line that misses the loop, which is
  // exactly the corner students are asked to identify.
  const endSystolicP = loop[loop.length - 7]?.p ?? dia
  const v0 = 12
  const espvrSlope = endSystolicP / Math.max(esvMl - v0, 5)
  const espvrEndV = Math.min(edvMl * 1.2, 320)
  const espvr = [
    { v: v0, p: 0 },
    { v: espvrEndV, p: espvrSlope * (espvrEndV - v0) },
  ]
  const edpvrCurve: PVLoopPoint[] = []
  for (let v = 20; v <= Math.min(edvMl * 1.25, 340); v += 8) {
    edpvrCurve.push({ v, p: edpvr(v, edvMl, edp) })
  }

  return { loop, espvr, edpvr: edpvrCurve, edvMl, esvMl, sys, dia, edp, endSystolicP }
}

/** Exponential end-diastolic relation, anchored to the current EDV and filling pressure. */
function edpvr(v: number, edvMl: number, edp: number) {
  const k = Math.log(Math.max(edp, 0.6) / 0.6) / Math.max(edvMl - 20, 10)
  return 0.6 * Math.exp(k * Math.max(v - 20, 0))
}

// ---------------------------------------------------------------------------
// Nephron sodium handling
// ---------------------------------------------------------------------------

export interface SegmentState {
  id: 'pct' | 'tal' | 'dct' | 'cd'
  name: string
  short: string
  transporter: string
  /** Fraction of the *filtered* load this segment reabsorbs right now. */
  reabsorbed: number
  /** Fraction of the filtered load still in the tubule when it leaves. */
  remaining: number
  /** Normal reabsorbed fraction, for comparison. */
  normalReabsorbed: number
  blocked: number
  drugs: string[]
}

export function nephronState(s: SimState, p: Params): {
  segments: SegmentState[]
  feNa: number
  filteredNa: number
  unaV: number
} {
  const e = computeEffective(p, s, s.sympathetic)
  const r = renal(p, s, e, s.sympathetic, s.map, s.cvp, 0.2 * s.ecfWater, 1)

  // Recreate the cascade so the diagram shows the same fractions the engine used.
  const pn = clamp(1 - 0.13 * (s.map / 93 - 1), 0.78, 1.15)
  const atIIProx = clamp(1 + 0.05 * (e.angII - 1), 0.9, 1.09)
  const anpProx = clamp(1 - 0.008 * (s.anp - 1), 0.95, 1.02)
  const fPct = clamp(DELIVERED_FRACTION.pct * (1 - p.blockPCT) * pn * atIIProx * anpProx, 0, 0.95)
  const osmoticPenalty = clamp(1 - 0.35 * clamp(p.osmoticLoad / 2, 0, 1), 0.55, 1)
  const afterPct = 1 - fPct * osmoticPenalty

  const fTal = clamp(DELIVERED_FRACTION.tal * (1 - p.blockTAL), 0, 0.98)
  const afterTal = afterPct * (1 - fTal)
  const fDct = clamp(DELIVERED_FRACTION.dct * (1 - p.blockDCT), 0, 0.98)
  const afterDct = afterTal * (1 - fDct)
  const pnDistal = clamp(1 - 0.35 * (s.map / 93 - 1), 0.35, 1.25)
  const aldoENaC = clamp(0.55 + 0.45 * e.aldo, 0.25, 1.18)
  const anpDistal = clamp(1 - 0.022 * (s.anp - 1), 0.72, 1.03)
  const fCd = clamp(
    DELIVERED_FRACTION.cd * (1 - p.blockENaC) * aldoENaC * pnDistal * anpDistal,
    0,
    0.99,
  )
  const afterCd = afterDct * (1 - fCd)

  const segments: SegmentState[] = [
    {
      id: 'pct',
      name: 'Proximal convoluted tubule',
      short: 'PCT',
      transporter: 'NHE3 / Na⁺-glucose · Na⁺-amino acid · carbonic anhydrase',
      reabsorbed: fPct * osmoticPenalty,
      remaining: afterPct,
      normalReabsorbed: 0.67,
      blocked: Math.max(p.blockPCT, clamp(p.osmoticLoad / 3, 0, 1)),
      drugs: ['Acetazolamide', 'SGLT2 inhibitors', 'Mannitol (osmotic)'],
    },
    {
      id: 'tal',
      name: 'Thick ascending limb',
      short: 'TAL',
      transporter: 'NKCC2 — and the lumen-positive potential it generates',
      reabsorbed: afterPct * fTal,
      remaining: afterTal,
      normalReabsorbed: 0.25,
      blocked: p.blockTAL,
      drugs: ['Furosemide', 'Bumetanide', 'Ethacrynic acid'],
    },
    {
      id: 'dct',
      name: 'Distal convoluted tubule',
      short: 'DCT',
      transporter: 'NCC — the cortical diluting segment',
      reabsorbed: afterTal * fDct,
      remaining: afterDct,
      normalReabsorbed: 0.05,
      blocked: p.blockDCT,
      drugs: ['Hydrochlorothiazide', 'Chlorthalidone', 'Metolazone'],
    },
    {
      id: 'cd',
      name: 'Collecting duct — principal cell',
      short: 'CD',
      transporter: 'ENaC, driven by aldosterone; ROMK secretes K⁺ alongside',
      reabsorbed: afterDct * fCd,
      remaining: afterCd,
      normalReabsorbed: 0.024,
      blocked: Math.max(p.blockENaC, p.blockMR * 0.8),
      drugs: ['Spironolactone', 'Eplerenone', 'Amiloride', 'Triamterene'],
    },
  ]

  return {
    segments,
    feNa: r.feNa,
    filteredNa: r.filteredNa * 1440,
    unaV: r.unaV,
  }
}
