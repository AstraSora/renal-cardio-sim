import baselineJson from './baseline.json'
import type { Params, SimState } from './types'
import {
  BODY_SURFACE_AREA,
  C_ART,
  C_PA,
  C_PV,
  C_VEN,
  DELIVERED_FRACTION,
  HEMATOCRIT,
  KF_0,
  K_PRELOAD_L,
  K_PRELOAD_R,
  PI_ARTERIAL,
  PLASMA_FRACTION_OF_ECF,
  P_BOWMAN,
  AUTOREG_HIGH,
  AUTOREG_LOW,
  PGC_TARGET,
  R_EFF_0,
  R_PULM_0,
  R_RENAL_VEN,
  R_SYS_0,
  SV_MAX_L,
  SV_MAX_R,
  TAU,
  V0_ART,
  V0_PA,
  V0_PV,
  V0_VEN,
  defaultState,
} from './constants'

/**
 * Clamp that also traps NaN. A silent NaN propagating through a feedback loop
 * turns a root find into a one-way ratchet, so anything non-finite is pinned to
 * the low bound rather than allowed to travel.
 */
export const clamp = (x: number, lo: number, hi: number) =>
  Number.isFinite(x) ? (x < lo ? lo : x > hi ? hi : x) : lo

/**
 * Exact update for a first-order relaxation dx/dt = (target − x)/tau.
 * Unconditionally stable for any dt, which is what lets the simulator
 * fast-forward days of RAAS and volume dynamics without blowing up.
 */
const relax = (x: number, target: number, tau: number, dt: number) =>
  x + (target - x) * (1 - Math.exp(-dt / tau))

/**
 * Robust scalar root find: expand a bracket outward from a warm-start guess
 * until the sign changes, then bisect. Bisection cannot diverge, and the warm
 * start keeps the bracket tight enough that 34 halvings are exact for our
 * purposes.
 */
function solve1D(
  f: (x: number) => number,
  guess: number,
  lo: number,
  hi: number,
): number {
  let a = clamp(guess - 0.5, lo, hi)
  let b = clamp(guess + 0.5, lo, hi)
  let fa = f(a)
  let fb = f(b)
  let width = 1
  for (let i = 0; i < 18 && fa * fb > 0; i++) {
    width *= 2
    a = clamp(guess - width, lo, hi)
    b = clamp(guess + width, lo, hi)
    fa = f(a)
    fb = f(b)
    if (a <= lo && b >= hi) break
  }
  // A non-finite residual means the bracket says nothing; fall back to the guess
  // rather than letting bisection march to an endpoint on false comparisons.
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return clamp(guess, lo, hi)
  if (fa * fb > 0) return Math.abs(fa) < Math.abs(fb) ? a : b
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2
    const fm = f(m)
    if (fa * fm <= 0) {
      b = m
      fb = fm
    } else {
      a = m
      fa = fm
    }
  }
  return (a + b) / 2
}

// ---------------------------------------------------------------------------
// Effective (post-drug, post-autonomic) parameters
// ---------------------------------------------------------------------------

export interface Effective {
  hr: number
  inoL: number
  inoR: number
  svr: number
  pvr: number
  v0Ven: number
  cArt: number
  angII: number
  aldo: number
  adh: number
}

/**
 * Baseline resting sympathetic tone is 1 and already contributes to resting
 * heart rate, contractility and vascular tone — which is why a β-blocker slows
 * a *resting* heart rate rather than doing nothing until the patient is
 * stressed. Each term is normalised so (tone = 1, gain = 1) ⇒ factor = 1.
 */
function autonomicFactors(p: Params, symp: number) {
  return {
    hrF: (1 + 0.9 * p.betaHRGain * symp) / 1.9,
    inoF: (1 + 0.6 * p.betaInoGain * symp) / 1.6,
    arterialF: (1 + 0.5 * p.alphaVascGain * symp) / 1.5,
    venousF: (1 + 0.35 * p.alphaVascGain * symp) / 1.35,
  }
}

export function computeEffective(p: Params, s: SimState, symp: number): Effective {
  const { hrF, inoF, arterialF, venousF } = autonomicFactors(p, symp)

  const angII = s.angII * p.at1Availability
  const aldo = s.aldo * (1 - p.blockMR)
  const adh = s.adh * (1 - p.blockV2)

  const hr = clamp(
    p.intrinsicHR *
      hrF *
      (1 - 0.3 * p.blockFunny) *
      (1 - 0.12 * p.blockCaChannel) *
      (1 - 0.18 * (p.vagalTone - 1)),
    25,
    220,
  )

  const inoL = clamp(p.contractilityL * inoF * (1 - 0.25 * p.blockCaChannel), 0.05, 3)
  const inoR = clamp(p.contractilityR * inoF * (1 - 0.25 * p.blockCaChannel), 0.05, 3)

  const svr = clamp(
    R_SYS_0 *
      p.arteriolarTone *
      arterialF *
      clamp(1 + 0.28 * (angII - 1), 0.55, 2.4) *
      clamp(1 + 0.02 * (adh - 1), 0.95, 1.3) *
      // Mineralocorticoid receptors in vessel wall and CNS raise vascular tone
      // independently of sodium retention, which is why MR antagonists lower
      // blood pressure beyond their natriuretic effect.
      clamp(1 + 0.07 * (aldo - 1), 0.85, 1.45) *
      clamp(1 - 0.02 * (s.anp - 1), 0.88, 1.04),
    3,
    90,
  )

  const pvr = clamp(R_PULM_0 * p.pulmonaryTone, 0.3, 20)

  // Venoconstriction shrinks the unstressed venous reservoir, converting
  // capacitance volume into stressed volume (↑ mean systemic filling pressure).
  const v0Ven = clamp(V0_VEN * (1 + 0.3 * (1 - venousF * p.venousTone)), V0_VEN * 0.78, V0_VEN * 1.3)

  const cArt = C_ART / clamp(p.arterialStiffness, 0.3, 4)

  return { hr, inoL, inoR, svr, pvr, v0Ven, cArt, angII, aldo, adh }
}

// ---------------------------------------------------------------------------
// Ventricular function
// ---------------------------------------------------------------------------

/**
 * Diastolic pressure–volume relation. Anchored so that a filling pressure of
 * 8 mmHg gives an EDV of ~115 mL and severe volume overload (30 mmHg) gives
 * ~220 mL, with the ceiling a dilated ventricle can actually reach.
 */
export function edvFromFilling(pFill: number, stiffness: number) {
  const p = Math.max(pFill, 0)
  return 0.031 + 0.3465 * (p / (p + 25 * stiffness))
}

/** Afterload sensitivity: a failing ventricle sits on the steep part of the curve. */
const afterloadSens = (ino: number, base: number) => clamp(base / ino, 0.08, 1.1)

/**
 * Left ventricular stroke volume at an explicit preload, arterial pressure and
 * contractility. Exposed so the afterload-sensitivity relation can be tested
 * directly rather than inferred from a whole-system response.
 */
export function strokeVolumeAt(pFill: number, pArt: number, ino: number, stiffness = 1) {
  const pf = Math.max(pFill, 0)
  const fPre = pf / (pf + K_PRELOAD_L * stiffness)
  const sens = afterloadSens(ino, 0.22)
  const fAfter = clamp(1 - sens * (pArt / 93 - 1), 0.1, 1.7)
  return clamp(SV_MAX_L * ino * fPre * fAfter, 0.001, 0.25)
}

// ---------------------------------------------------------------------------
// Quasi-steady-state circulation solve
// ---------------------------------------------------------------------------

export interface Circulation {
  pArt: number
  pVen: number
  pPulmArt: number
  pPulmVen: number
  co: number
  coR: number
  svL: number
  svR: number
  edv: number
  esv: number
  ef: number
}

/**
 * Left-heart output for a given filling pressure. Because arterial pressure is
 * itself CO·SVR + CVP and stroke volume falls linearly with arterial pressure,
 * the pair can be solved in closed form rather than iterated:
 *
 *   CO = A − B·Pa   and   Pa = Pv + CO·SVR   ⇒   Pa = (Pv + SVR·A)/(1 + SVR·B)
 */
function leftHeart(pPulmVen: number, pVen: number, e: Effective, p: Params) {
  const pf = Math.max(pPulmVen, 0)
  const fPre = pf / (pf + K_PRELOAD_L * p.diastolicStiffness)
  const k = e.hr * SV_MAX_L * e.inoL * fPre
  const sens = afterloadSens(e.inoL, 0.22)
  const A = k * (1 + sens)
  const B = (k * sens) / 93
  let pArt = (pVen + e.svr * A) / (1 + e.svr * B)
  let co = A - B * pArt
  // Re-impose the clamps that the closed form assumed away.
  const fAfterRaw = 1 - sens * (pArt / 93 - 1)
  if (fAfterRaw < 0.1 || fAfterRaw > 1.7) {
    const fAfter = clamp(fAfterRaw, 0.1, 1.7)
    co = e.hr * clamp(SV_MAX_L * e.inoL * fPre * fAfter, 0.001, 0.25)
    pArt = pVen + co * e.svr
  }
  co = Math.max(co, 0.02)
  pArt = Math.max(pArt, pVen + 1)
  return { co, pArt, sv: co / e.hr }
}

function rightHeart(pVen: number, pPulmVen: number, e: Effective) {
  const pf = Math.max(pVen, 0)
  const fPre = pf / (pf + K_PRELOAD_R)
  const k = e.hr * SV_MAX_R * e.inoR * fPre
  const sens = afterloadSens(e.inoR, 0.30)
  const A = k * (1 + sens)
  const B = (k * sens) / 14
  let pPulmArt = (pPulmVen + e.pvr * A) / (1 + e.pvr * B)
  let co = A - B * pPulmArt
  const fAfterRaw = 1 - sens * (pPulmArt / 14 - 1)
  if (fAfterRaw < 0.1 || fAfterRaw > 1.7) {
    const fAfter = clamp(fAfterRaw, 0.1, 1.7)
    co = e.hr * clamp(SV_MAX_R * e.inoR * fPre * fAfter, 0.001, 0.25)
    pPulmArt = pPulmVen + co * e.pvr
  }
  co = Math.max(co, 0.02)
  pPulmArt = Math.max(pPulmArt, pPulmVen + 0.5)
  return { co, pPulmArt, sv: co / e.hr }
}

/**
 * Solve the closed loop for the pressure distribution that simultaneously
 * (a) balances left against right ventricular output and (b) accounts for
 * exactly the blood volume present. This is Guyton's cardiac-output /
 * venous-return intersection generalised to a four-compartment closed circuit,
 * and it is what makes left-sided failure back up into the lungs while
 * right-sided failure backs up into the systemic veins.
 */
export function solveCirculation(
  bloodVolume: number,
  e: Effective,
  p: Params,
  warm: { pVen: number; pPulmVen: number } = { pVen: 3, pPulmVen: 8 },
): Circulation {
  // Inner: given systemic venous pressure, find the pulmonary venous pressure
  // at which the two ventricles put out the same amount.
  const balance = (pVen: number, guess: number) => {
    const r = rightHeart(pVen, guess, e)
    const pPulmVen = solve1D(
      (x) => leftHeart(x, pVen, e, p).co - rightHeart(pVen, x, e).co,
      guess,
      0,
      70,
    )
    const left = leftHeart(pPulmVen, pVen, e, p)
    const right = rightHeart(pVen, pPulmVen, e)
    void r
    return { pPulmVen, left, right }
  }

  let innerGuess = warm.pPulmVen
  const volumeResidual = (pVen: number) => {
    const b = balance(pVen, innerGuess)
    innerGuess = b.pPulmVen
    const v =
      V0_ART +
      e.cArt * b.left.pArt +
      e.v0Ven +
      C_VEN * pVen +
      V0_PA +
      C_PA * b.right.pPulmArt +
      V0_PV +
      C_PV * b.pPulmVen
    return v - bloodVolume
  }

  const pVen = solve1D(volumeResidual, warm.pVen, -4, 45)
  const b = balance(pVen, innerGuess)

  const edv = edvFromFilling(b.pPulmVen, p.diastolicStiffness)
  const svL = b.left.sv
  const esv = Math.max(edv - svL, 0.005)

  return {
    pArt: b.left.pArt,
    pVen,
    pPulmArt: b.right.pPulmArt,
    pPulmVen: b.pPulmVen,
    co: b.left.co,
    coR: b.right.co,
    svL,
    svR: b.right.sv,
    edv,
    esv,
    ef: clamp(svL / edv, 0.02, 0.9),
  }
}

// ---------------------------------------------------------------------------
// Kidney
// ---------------------------------------------------------------------------

export interface RenalResult {
  rbf: number
  rpf: number
  gfr: number
  ff: number
  pgc: number
  filteredNa: number
  feNa: number
  unaV: number
  distalNaDelivery: number
  maculaDensaSignal: number
  ukv: number
  urineOutput: number
  urineOsm: number
  freeWaterClearance: number
  osmolarClearance: number
  rAff: number
  rEff: number
}

export function renal(
  p: Params,
  s: SimState,
  e: Effective,
  symp: number,
  map: number,
  cvp: number,
  plasmaVolume: number,
  previousDistalDelivery: number,
): RenalResult {
  // Renal perfusion pressure — reduced by a stenotic renal artery, which is the
  // entire mechanism of renovascular hypertension.
  const rpp = Math.max(map * (1 - clamp(p.renalArteryStenosis, 0, 0.6)), 5)

  // Tubuloglomerular feedback: the macula densa constricts the afferent
  // arteriole when it senses *more* NaCl. Loop diuretics block NKCC2 in the
  // macula densa itself, so it is blinded and TGF is abolished.
  const sensed = previousDistalDelivery * (1 - p.blockTAL)
  const tgf = clamp(1 + 0.30 * p.tgfGain * (sensed - 1), 0.6, 1.9)

  // Angiotensin II acts preferentially on the efferent arteriole. This asymmetry
  // is what lets ATII defend GFR when renal perfusion falls — and what makes an
  // ACE inhibitor drop GFR when that defence is withdrawn.
  const rEff = clamp(
    R_EFF_0 *
      p.efferentTone *
      clamp(1 + 0.55 * (e.angII - 1), 0.35, 3.5) *
      clamp(1 + 0.25 * (symp - 1) * p.alphaVascGain, 0.6, 2.2) *
      clamp(1 + 0.03 * (s.anp - 1), 0.95, 1.2),
    3,
    500,
  )

  // Myogenic autoregulation. What the afferent arteriole holds constant is the
  // *pressure it drops*, not its own resistance: it sets whatever resistance
  // delivers a glomerular capillary pressure of ~48 mmHg at the flow that
  // actually results. Solving for that resistance in closed form —
  //   Pgc = P − Q·R_aff  with  Q = (P − CVP)/(R_aff + R_eff + R_ven)
  //   ⇒ R_aff = D·(R_eff + R_ven)/(P_auto − CVP − D),  D = P_auto − Pgc_target
  // — is what makes GFR fall in heart failure rather than rise. Pinning the
  // resistance instead lets a rise in efferent tone push Pgc upward, because
  // less flow then crosses the same afferent resistance.
  const pAuto = clamp(rpp, AUTOREG_LOW, AUTOREG_HIGH)
  const dropNeeded = pAuto - PGC_TARGET
  // The autoregulatory set-up uses a blend of the *reference* post-glomerular
  // resistance and the current one. Using the current value alone would make
  // autoregulation perfect — the afferent arteriole would exactly cancel any
  // efferent constriction, and filtration fraction could never rise. Since
  // autoregulation senses perfusion pressure rather than efferent tone, it only
  // partly follows it, which is what lets angiotensin II raise Pgc and FF while
  // renal plasma flow falls.
  const w = 0.6
  const r2Ref = R_EFF_0 + R_RENAL_VEN
  const r2Now = rEff + R_RENAL_VEN
  const r2Blend = Math.pow(r2Ref, 1 - w) * Math.pow(r2Now, w)
  const rAffAuto = clamp(
    (dropNeeded * r2Blend) / Math.max(pAuto - Math.max(cvp, 0) - dropNeeded, 1),
    4,
    400,
  )

  // Drugs, hormones and tubuloglomerular feedback act *on top of* the
  // autoregulated tone, so an agent that constricts the afferent arteriole is
  // not silently cancelled by autoregulation.
  const rAff = clamp(
    rAffAuto *
      p.afferentTone *
      tgf *
      clamp(1 + 0.45 * (symp - 1) * p.alphaVascGain, 0.5, 2.8) *
      clamp(1 + 0.12 * (e.angII - 1), 0.7, 2.0) *
      clamp(1 - 0.04 * (s.anp - 1), 0.85, 1.1),
    4,
    500,
  )

  // Flows "per full complement of nephrons" — the pressure profile inside a
  // single glomerulus does not change just because other nephrons were lost.
  const rbfFull = Math.max(
    (rpp - Math.max(cvp, 0)) / (rAff + rEff + R_RENAL_VEN),
    0.001,
  )
  const pgc = Math.max(rpp - rbfFull * rAff, 1)
  const rpfFull = rbfFull * (1 - HEMATOCRIT)

  // Glomerular Starling forces, with oncotic pressure rising along the
  // capillary as protein-free filtrate leaves — hence the dependence on FF.
  const piA = clamp(
    PI_ARTERIAL * p.plasmaOncotic * Math.pow(2.8 / Math.max(plasmaVolume, 0.8), 0.8),
    8,
    45,
  )
  const kf = KF_0 * p.kfMultiplier
  // Filtration fraction and mean oncotic pressure are mutually determined: more
  // filtration concentrates the protein left behind, which opposes further
  // filtration. Naive fixed-point iteration on this pair *oscillates* rather
  // than converging whenever the loop is tight (as it is in CKD hyperfiltration
  // or behind a stenosis), so the self-consistent point is bracketed instead.
  // The residual is monotone decreasing in FF, so bisection is exact.
  const gfrAtFF = (f: number) => {
    const piE = piA / Math.max(1 - clamp(f, 0, 0.9), 0.1)
    const piMean = (piA + piE) / 2
    return Math.max(kf * (pgc - P_BOWMAN - piMean), 0)
  }
  const ff =
    rpfFull > 1e-6
      ? clamp(solve1D((f) => gfrAtFF(f) / rpfFull - f, 0.2, 0, 0.9), 0, 0.9)
      : 0
  const gfrFull = Math.min(gfrAtFF(ff), rpfFull * 0.9)

  const mass = clamp(p.nephronMass, 0.02, 1)
  const gfr = gfrFull * mass
  const rbf = rbfFull * mass
  const rpf = rpfFull * mass

  // --- Tubular sodium handling ------------------------------------------------
  const filteredNa = gfr * s.serumNa // mEq/min

  // Pressure natriuresis acts largely by reducing proximal reabsorption (raised
  // peritubular hydrostatic pressure, medullary washout, reduced ATII). This is
  // the near-infinite-gain loop that ultimately sets long-term arterial pressure.
  // The lower clamps set the maximum fractional sodium excretion the kidney can
  // reach. They have to be wide enough for a severely reduced nephron mass to
  // achieve sodium balance at all — a remnant kidney excretes 10% or more of its
  // filtered sodium. Too narrow a ceiling and the model cannot balance, so volume
  // expands without limit instead of settling at a higher pressure.
  const pn = clamp(1 - 0.13 * (rpp / 93 - 1), 0.66, 1.15)
  const atIIProximal = clamp(1 + 0.05 * (e.angII - 1), 0.9, 1.09)
  // Natriuretic peptides inhibit sodium reabsorption directly — a modest
  // proximal effect and a strong one on the inner medullary collecting duct.
  // This is their principal action; treating them as pure vasodilators would
  // let volume expansion suppress vascular tone without ever excreting the salt.
  const anpProximal = clamp(1 - 0.008 * (s.anp - 1), 0.95, 1.02)
  const fPct = clamp(
    DELIVERED_FRACTION.pct * (1 - p.blockPCT) * pn * atIIProximal * anpProximal,
    0,
    0.95,
  )

  // An osmotic load (mannitol, or filtered glucose above the transport maximum)
  // holds water in the tubule and drags sodium past the proximal tubule.
  const osmoticPenalty = clamp(1 - 0.35 * clamp(p.osmoticLoad / 2, 0, 1), 0.55, 1)
  const afterPct = 1 - fPct * osmoticPenalty

  const fTal = clamp(DELIVERED_FRACTION.tal * (1 - p.blockTAL), 0, 0.98)
  const afterTal = afterPct * (1 - fTal)

  const fDct = clamp(DELIVERED_FRACTION.dct * (1 - p.blockDCT), 0, 0.98)
  const afterDct = afterTal * (1 - fDct)

  // Pressure natriuresis is not purely proximal: raised perfusion pressure also
  // withdraws ENaC and NHE3 from the apical membrane distally. Including the
  // distal limb is what gives the renal function curve its steep (near
  // infinite-gain) slope, so that a failing kidney reaches sodium balance at a
  // realistic pressure rather than running away.
  const pnDistal = clamp(1 - 0.35 * (rpp / 93 - 1), 0.18, 1.25)
  const aldoENaC = clamp(0.55 + 0.45 * e.aldo, 0.15, 1.18)
  const anpDistal = clamp(1 - 0.022 * (s.anp - 1), 0.72, 1.03)

  // Adaptation of the remnant kidney (Bricker's intact nephron hypothesis, the
  // "magnification phenomenon"). As nephrons are lost, each survivor faces a far
  // larger solute load and reduces its *fractional* reabsorption, so fractional
  // sodium excretion climbs from under 1% toward 10% or more. Without this the
  // model can only excrete sodium by raising pressure, and a severely reduced
  // nephron mass could never reach balance at any survivable blood pressure —
  // it would expand its extracellular volume without limit instead.
  const remnantEscape = clamp(Math.pow(mass, 0.7), 0.1, 1)

  const fCd = clamp(
    DELIVERED_FRACTION.cd * (1 - p.blockENaC) * aldoENaC * pnDistal * anpDistal * remnantEscape,
    0,
    0.99,
  )
  const feNaFraction = Math.max(afterDct * (1 - fCd), 0.0002)

  const unaV = feNaFraction * filteredNa * 1440 // mEq/day

  // Fraction of the *normal* load arriving at the macula densa (end of the TAL),
  // normalised to 1 — the input to tubuloglomerular feedback.
  // Tubuloglomerular feedback is a *single-nephron* signal. Dividing by the
  // surviving nephron mass is what makes a remnant kidney show single-nephron
  // hyperfiltration with an appropriately raised macula densa signal, rather
  // than falsely reading the whole-kidney fall in filtered load as "low flow".
  const normalAfterTal = (1 - DELIVERED_FRACTION.pct) * (1 - DELIVERED_FRACTION.tal)
  const distalNaDelivery = clamp(
    (afterTal * (filteredNa / mass)) / (normalAfterTal * 17.4),
    0.05,
    12,
  )

  // Sodium and water arriving at the *collecting duct* — downstream of the DCT,
  // and therefore the correct driver of principal-cell potassium secretion.
  // Reading the macula densa signal here instead would make a thiazide, which
  // acts between the two sites, appear not to waste potassium at all.
  const normalAfterDct = normalAfterTal * (1 - DELIVERED_FRACTION.dct)
  const cdDelivery = clamp(
    (afterDct * (filteredNa / mass)) / (normalAfterDct * 17.4),
    0.05,
    12,
  )

  // --- Potassium secretion ----------------------------------------------------
  // Principal-cell K secretion tracks aldosterone and distal tubular flow, and
  // needs ENaC-mediated Na entry to generate the lumen-negative driving force.
  // The plasma-K term is steep because the kidney defends serum K hard, but it
  // has a floor: obligatory K losses continue even in hypokalaemia, which is
  // why renal K wasting can sustain a low serum K.
  // Whole-kidney potassium excretion is the per-nephron secretion rate times the
  // number of nephrons left to do it. Omitting the nephron-mass term would let
  // an almost anuric kidney go on excreting potassium normally — and would mean
  // chronic kidney disease never produced the hyperkalaemia that defines it.
  // Surviving nephrons also adapt: each secretes considerably more potassium per
  // nephron than it did, largely aldosterone-independently. This is the
  // potassium counterpart of the sodium magnification phenomenon above.
  const kAdaptation = clamp(Math.pow(mass, -0.35), 1, 2.5)

  const ukv = clamp(
    70 *
      mass *
      kAdaptation *
      Math.pow(clamp(cdDelivery, 0.1, 12), 0.55) *
      // Aldosterone is not the only route: flow-activated BK channels secrete
      // potassium independently of it, so mineralocorticoid blockade cannot
      // switch distal potassium secretion off entirely.
      clamp(0.5 + 0.5 * e.aldo, 0.25, 3.0) *
      (1 - 0.75 * p.blockENaC) *
      clamp(Math.pow(s.serumK / 4.2, 2.5), 0.15, 3.5),
    8,
    500,
  )

  // --- Water ------------------------------------------------------------------
  const adhEff = e.adh
  // Loop diuretics wash out the medullary gradient, so urine cannot be
  // concentrated beyond isotonic however much ADH is present (isosthenuria).
  const maxOsm = 300 + 900 * Math.pow(1 - clamp(p.blockTAL, 0, 1), 2.5)
  // Thiazides block the cortical diluting segment, so urine cannot be made
  // maximally *dilute* — the mechanism of thiazide-induced hyponatraemia.
  const minOsm = 50 + 250 * clamp(p.blockDCT, 0, 1)
  const urineOsm = clamp(
    minOsm + (1200 - minOsm) * (adhEff / (adhEff + 0.9)),
    Math.min(minOsm, maxOsm),
    maxOsm,
  )

  const soluteLoad = 2 * unaV + 2 * ukv + 300 + clamp(p.osmoticLoad, 0, 8) * 1440 * 0.25
  const urineOutput = clamp(soluteLoad / urineOsm, 0.05, 25)
  const osmolarClearance = soluteLoad / Math.max(s.serumOsm, 200)
  const freeWaterClearance = urineOutput - osmolarClearance

  return {
    rbf,
    rpf,
    gfr,
    ff,
    pgc,
    filteredNa,
    feNa: feNaFraction * 100,
    unaV,
    distalNaDelivery,
    maculaDensaSignal: sensed,
    ukv,
    urineOutput,
    urineOsm,
    freeWaterClearance,
    osmolarClearance,
    rAff,
    rEff,
  }
}

// ---------------------------------------------------------------------------
// Integration
// ---------------------------------------------------------------------------

/** Largest internal step, in simulated minutes. */
const MAX_DT = 1.0

/** Warm-start cache carried on the state object so each solve starts near its answer. */
interface Warm {
  pVen: number
  pPulmVen: number
  symp: number
  distal: number
}
const warmOf = (s: SimState): Warm =>
  (s as SimState & { _warm?: Warm })._warm ?? {
    pVen: 3,
    pPulmVen: 8,
    symp: s.sympathetic,
    distal: 1,
  }

export function step(state: SimState, p: Params, dtMinutes: number): SimState {
  let s = state
  let remaining = dtMinutes
  let guard = 0
  while (remaining > 1e-9 && guard++ < 20000) {
    const dt = Math.min(remaining, MAX_DT)
    s = microStep(s, p, dt)
    remaining -= dt
  }
  return s
}

function microStep(prev: SimState, p: Params, dt: number): SimState {
  const s = { ...prev }
  const warm = warmOf(prev)

  // ---- Concentrations from the integrated pools ----
  s.ecfWater = clamp(s.ecfWater, 5, 45)
  s.serumNa = clamp(s.naBody / s.ecfWater, 100, 180)
  const plasmaVolume = PLASMA_FRACTION_OF_ECF * s.ecfWater
  const bloodVolume = plasmaVolume / (1 - HEMATOCRIT)
  s.bloodVolume = bloodVolume
  // The effective distribution volume for potassium is larger than the ECF
  // because the very large intracellular pool buffers acute changes.
  // MODELLING CHOICE: ≈3× ECF.
  s.serumK = clamp((s.kBody - s.kShifted) / (3 * s.ecfWater), 1.2, 9.5)
  s.serumOsm = 2 * s.serumNa + 10

  // ---- Circulation ⟷ baroreflex fixed point --------------------------------
  // The arterial baroreflex operates on a ~5 s time constant, far faster than
  // anything the simulator displays, so it is resolved as an algebraic fixed
  // point against the circulation rather than integrated. Integrating it
  // against a quasi-steady-state circulation would produce a numerical limit
  // cycle with no physiological meaning.
  // The loop gain of baroreflex-on-circulation exceeds 1, so a damped fixed-point
  // iteration oscillates. The residual is monotone in sympathetic tone, though,
  // so a bracketed root find lands on the operating point directly.
  let cache: Circulation | null = null
  let warmP = { pVen: warm.pVen, pPulmVen: warm.pPulmVen }
  const baroResidual = (sy: number) => {
    const cc = solveCirculation(bloodVolume, computeEffective(p, s, sy), p, warmP)
    warmP = { pVen: cc.pVen, pPulmVen: cc.pPulmVen }
    cache = cc
    // Two drives. The arterial baroreflex responds to pressure but resets over
    // days, so it cannot sustain tone in chronic hypertension. Arterial
    // underfilling — a cardiac output too low for the circulation, regardless of
    // how much total volume is present — does sustain it, and is why heart
    // failure and cirrhosis are sympathetically activated despite oedema.
    const baro =
      2 / (1 + Math.exp((clamp(p.baroGain, 0, 3) * (cc.pArt - s.baroSetpoint)) / 12))
    // Asymmetric on purpose: a cardiac index below normal recruits sympathetic
    // tone, but a cardiac index above normal does not suppress it further. If
    // the term were symmetric it would act as a second pressure-buffering loop
    // and volume-dependent hypertension could never develop.
    const underfilling = clamp(
      1 + 0.9 * Math.max(0, 1 - cc.co / BODY_SURFACE_AREA / 2.67),
      1,
      2.4,
    )
    const target = clamp(p.centralSympathetic * baro * underfilling, 0.05, 4)
    return target - sy
  }
  const symp = solve1D(baroResidual, warm.symp, 0.05, 4)
  baroResidual(symp)
  const c = cache as unknown as Circulation
  s.sympathetic = symp
  const e = computeEffective(p, s, symp)

  s.map = c.pArt
  s.cvp = c.pVen
  s.pcwp = c.pPulmVen
  s.paMean = c.pPulmArt
  s.co = c.co
  s.ci = c.co / BODY_SURFACE_AREA
  s.svLeft = c.svL
  s.svRight = c.svR
  s.hr = e.hr
  s.edv = c.edv
  s.esv = c.esv
  s.ef = c.ef
  s.svr = e.svr
  s.pvr = e.pvr

  s.pulsePressure = clamp(c.svL / e.cArt, 5, 160)
  s.systolic = s.map + (2 / 3) * s.pulsePressure
  s.diastolic = s.map - (1 / 3) * s.pulsePressure

  // Baroreceptors reset toward the prevailing pressure over days, which is why
  // the baroreflex cannot be the long-term regulator of arterial pressure.
  // Resetting is near-complete (85%); the sustained sympathetic activation of
  // chronic heart failure comes from the underfilling term above, not from a
  // baroreflex that refuses to adapt. MODELLING CHOICE.
  s.baroSetpoint = relax(s.baroSetpoint, 0.85 * s.map + 0.15 * 93, TAU.baroReset, dt)

  // ---- Kidney ----
  const r = renal(p, s, e, symp, s.map, s.cvp, plasmaVolume, warm.distal)
  s.rbf = r.rbf
  s.rpf = r.rpf
  s.gfr = r.gfr
  s.ff = r.ff
  s.pgc = r.pgc
  s.filteredNa = r.filteredNa
  s.feNa = r.feNa
  s.unaV = r.unaV
  s.urineOutput = r.urineOutput
  s.urineOsm = r.urineOsm
  s.freeWaterClearance = r.freeWaterClearance

  // ---- Body fluid balance ----
  const thirst =
    1.0 * clamp((s.serumOsm - 292) / 8, 0, 2.0) + 0.8 * clamp((e.angII - 1) / 2, 0, 1.5)
  // Voluntary intake is itself osmotically modulated — a profoundly hypo-osmolar
  // person loses the drive to drink. Without this the fixed intake term dilutes
  // the body without limit instead of settling at a new steady state.
  const drinkAppetite = clamp((s.serumOsm - 250) / 40, 0.25, 1)
  const waterIn = (p.waterIntake * drinkAppetite + thirst) / 1440
  const insensible = 0.8 / 1440
  const waterOut = r.urineOutput / 1440

  s.ecfWater = clamp(s.ecfWater + (waterIn - insensible - waterOut) * dt, 5, 45)
  s.naBody = clamp(s.naBody + (p.naIntake / 1440 - r.unaV / 1440) * dt, 400, 6000)
  // The colon secretes potassium too, and that route is strongly upregulated
  // when the kidney fails — in advanced renal disease it can carry a third of
  // total potassium excretion. Without it the model makes chronic kidney
  // disease far more hyperkalaemic than it really is.
  const colonicK = clamp(10 * Math.pow(s.serumK / 4.2, 2.2), 4, 60)

  // Intake and excretion change total body potassium; a transcellular shift does
  // not. Insulin and β2 agonists load `kShifted`, which then relaxes back over a
  // few hours — so the level rebounds unless something has actually excreted the
  // potassium in the meantime.
  s.kBody = clamp(
    s.kBody + (p.kIntake / 1440 - r.ukv / 1440 - colonicK / 1440) * dt,
    30,
    900,
  )
  // Insulin acts on Na⁺/K⁺-ATPase within minutes, so the shift equilibrates on a
  // ~30 min time constant — fast enough to be the emergency manoeuvre it is.
  s.kShifted = relax(s.kShifted, p.kShiftIn, 30, dt)

  // ---- Acid–base ----
  // Loop and thiazide diuretics generate a hypokalaemic contraction alkalosis
  // (volume contraction → ↑ATII/aldosterone → ↑distal H⁺ secretion); carbonic
  // anhydrase inhibition and aldosterone blockade do the reverse.
  const alkalosisDrive =
    22 * (p.blockTAL + p.blockDCT) * clamp(e.aldo, 0, 3) -
    60 * p.blockPCT -
    16 * (p.blockMR + p.blockENaC)
  const hco3Target = clamp(
    24 + 0.15 * (alkalosisDrive + p.bicarbDrift) - 1.2 * clamp(s.serumK - 4.2, -3, 0),
    6,
    45,
  )
  s.hco3 = relax(s.hco3, hco3Target, 240, dt)

  // Respiratory compensation: Winter's formula for metabolic acidosis, and a
  // rise of ≈0.7 mmHg pCO₂ per 1 mEq/L HCO₃⁻ for metabolic alkalosis.
  const pco2Target =
    s.hco3 < 24 ? clamp(1.5 * s.hco3 + 8, 10, 60) : clamp(40 + 0.7 * (s.hco3 - 24), 35, 60)
  s.pco2 = clamp(
    relax(s.pco2, pco2Target / clamp(p.respiratoryDrive, 0.3, 3), 12, dt),
    8,
    110,
  )
  s.ph = clamp(6.1 + Math.log10(s.hco3 / (0.03 * s.pco2)), 6.6, 7.85)
  s.anionGap = 10 + p.unmeasuredAnions

  // ---- Neurohumoral loops ----
  const rppRenal = Math.max(s.map * (1 - clamp(p.renalArteryStenosis, 0, 0.6)), 5)
  const reninTarget = clamp(
    (p.reninRelease *
      clamp(Math.pow(93 / rppRenal, 3.0), 0.15, 12) *
      // β1 receptors on juxtaglomerular cells: blockade suppresses renin release
      // whatever the prevailing sympathetic tone, which is why β-blockers lower
      // renin even as reflex sympathetic drive rises.
      clamp((1 + 2.0 * p.betaHRGain * symp) / 3.0, 0.12, 4) *
      clamp(Math.pow(1 / clamp(r.maculaDensaSignal, 0.05, 8), 0.6), 0.3, 5)) /
      (clamp(1 + 0.5 * (e.angII - 1), 0.4, 4) * clamp(1 + 0.05 * (s.anp - 1), 1, 1.8)),
    0.02,
    25,
  )
  s.renin = relax(s.renin, reninTarget, TAU.renin, dt)

  // ≈15% of angiotensin II generation is ACE-independent (chymase), which is
  // why an ACE inhibitor never drives ATII fully to zero.
  s.angII = relax(
    s.angII,
    clamp(s.renin * (0.85 * clamp(p.aceActivity, 0, 2) + 0.15), 0.01, 25),
    TAU.angII,
    dt,
  )

  const kDrive = clamp(1 + 0.6 * (s.serumK - 4.2), 0.15, 4)
  s.aldo = relax(
    s.aldo,
    clamp(
      p.aldoSynthesis *
        (0.75 * (s.angII * p.at1Availability) + 0.25 * kDrive) *
        clamp(1 - 0.025 * (s.anp - 1), 0.7, 1.03),
      0.02,
      22,
    ),
    TAU.aldo,
    dt,
  )

  // ADH: an exponential osmotic drive multiplied by a steep non-osmotic
  // (baroreceptor) drive that only engages once volume loss exceeds ~7–10%.
  // The osmotic and non-osmotic drives are additive, not multiplicative. That
  // matters: with a multiplicative form a falling osmolality would switch off
  // the baroreceptor drive, and the model could never produce the hypovolaemic
  // hyponatraemia that is the whole point of the non-osmotic pathway.
  const osmoticDrive = clamp(Math.exp(0.35 * (s.serumOsm - 290)), 0.02, 12)
  // The non-osmotic drive comes from the *arterial* baroreceptors, so it tracks
  // sympathetic outflow rather than total blood volume. That distinction is the
  // whole reason heart failure — which is volume-overloaded yet arterially
  // underfilled — produces a high ADH and a dilutional hyponatraemia.
  const nonOsmoticDrive = 6 * Math.pow(clamp(symp - 1.08, 0, 1.7), 1.3)
  s.adh = relax(
    s.adh,
    clamp(p.adhSecretion * (osmoticDrive + nonOsmoticDrive) + p.adhAutonomous, 0.005, 30),
    TAU.adh,
    dt,
  )

  // Natriuretic peptides: released on atrial and ventricular stretch, cleared by
  // neprilysin — so neprilysin inhibition raises the measured level.
  // Release saturates: atrial stretch cannot drive secretion without limit.
  const stretch = Math.max(0, s.pcwp - 8) + 0.6 * Math.max(0, s.cvp - 4)
  s.anp = relax(
    s.anp,
    clamp((1 + 6 * (stretch / (stretch + 9))) / clamp(p.neprilysinActivity, 0.1, 2), 0.2, 14),
    TAU.anp,
    dt,
  )

  // ---- Nitrogenous waste ----
  // Creatinine distribution volume ≈ total body water (420 dL); production
  // ≈1.25 mg/min (≈1.8 g/day).
  s.creatinine = clamp(
    s.creatinine + ((1.25 - s.gfr * s.creatinine * 10) / 420) * dt,
    0.2,
    25,
  )

  // Urea is reabsorbed with water proximally and, under ADH, in the collecting
  // duct — so low tubular flow disproportionately raises the BUN. This is the
  // origin of the prerenal BUN:creatinine ratio above 20:1.
  const ureaReabs = clamp(
    0.45 + 0.32 * clamp(1 - Math.min(r.urineOutput, 2.2) / 1.5, 0, 1) + 0.06 * (e.angII - 1),
    0.4,
    0.88,
  )
  s.bun = relax(
    s.bun,
    clamp((14 * 0.125 * 0.55) / Math.max(s.gfr * (1 - ureaReabs), 0.002), 3, 250),
    300,
    dt,
  )
  s.bunCrRatio = s.bun / Math.max(s.creatinine, 0.1)

  // ---- Consequences ----
  s.lungWater =
    1 + Math.max(0, s.pcwp - 15) / 12 + Math.max(0, 1 - p.plasmaOncotic) * 0.4
  s.peripheralEdema =
    Math.max(0, s.cvp - 8) / 10 + Math.max(0, 1 - p.plasmaOncotic) * 0.5
  s.bnp = clamp(
    (30 + 42 * Math.max(0, s.pcwp - 10) + 16 * Math.max(0, s.cvp - 8)) /
      Math.pow(clamp(p.neprilysinActivity, 0.1, 2), 0.6),
    5,
    6000,
  )

  const wallStress = (s.systolic * Math.cbrt(s.edv / 0.115)) / 120
  s.mvo2 = clamp(
    0.45 * ((s.hr * s.systolic) / (72 * 120)) + 0.35 * wallStress + 0.2 * e.inoL,
    0.15,
    5,
  )

  // ---- ECG intervals ----
  s.prInterval = clamp(
    (160 *
      (1 + 0.9 * p.blockCaChannel) *
      (1 + 0.55 * (p.vagalTone - 1)) *
      (1 + 0.35 * Math.max(0, s.serumK - 5.5))) /
      clamp(p.avConduction, 0.15, 2) /
      clamp(1 + 0.25 * (symp - 1) * p.betaHRGain, 0.5, 2),
    90,
    600,
  )
  s.qrsDuration = clamp(
    90 * (1 + 0.85 * p.blockNaChannel) * (1 + 0.3 * Math.max(0, s.serumK - 5.5)),
    70,
    260,
  )
  const rr = 60 / clamp(s.hr, 25, 220)
  const qtBase =
    390 *
    (1 + 0.42 * p.blockKChannel) *
    (1 + 0.12 * p.blockNaChannel) *
    (1 + 0.1 * clamp(4.2 - s.serumK, 0, 2.5))
  s.qtInterval = clamp(qtBase * Math.sqrt(rr / 0.833), 250, 800)
  s.qtc = clamp(s.qtInterval / Math.sqrt(rr), 300, 800)

  s.t = prev.t + dt
  ;(s as SimState & { _warm?: Warm })._warm = {
    pVen: Number.isFinite(c.pVen) ? c.pVen : 3,
    pPulmVen: Number.isFinite(c.pPulmVen) ? c.pPulmVen : 8,
    symp: Number.isFinite(symp) ? symp : 1,
    distal: Number.isFinite(r.distalNaDelivery) ? r.distalNaDelivery : 1,
  }
  return sanitize(s, prev)
}

/**
 * Last line of defence. Extreme parameter combinations (a barely-beating heart
 * plus an almost-absent kidney, say) can drive an intermediate quantity to a
 * non-finite value. A teaching simulator must degrade to the last good number
 * rather than render NaN at a student, so any non-finite field falls back to
 * its previous value.
 */
function sanitize(s: SimState, prev: SimState): SimState {
  for (const key of Object.keys(s) as (keyof SimState)[]) {
    const v = s[key]
    if (typeof v === 'number' && !Number.isFinite(v)) {
      ;(s[key] as number) = typeof prev[key] === 'number' ? (prev[key] as number) : 0
    }
  }
  return s
}

// ---------------------------------------------------------------------------
// Convenience
// ---------------------------------------------------------------------------

/**
 * The equilibrated healthy adult, precomputed at build time by
 * `scripts/build-baseline.mjs`. Settling this state takes several seconds,
 * which is far too long to spend on first paint; every scenario starts from
 * the same healthy person, so it is computed once and cached.
 * `baseline.test.ts` asserts the cached value still matches a fresh
 * equilibration, so it cannot silently go stale.
 */
export function healthyBaseline(): SimState {
  return { ...(baselineJson as unknown as SimState), t: 0 }
}

/**
 * Run the model forward until it stops moving, so a scenario starts from a true
 * steady state rather than mid-transient.
 */
export function equilibrate(p: Params, minutes = 60 * 240, from?: SimState): SimState {
  let s = from ? { ...from } : defaultState()
  const bigStep = 6
  const n = Math.ceil(minutes / bigStep)
  for (let i = 0; i < n; i++) {
    const before = s
    s = step(s, p, bigStep)
    // Stop early once nothing meaningful is still moving.
    if (
      i > 40 &&
      Math.abs(s.map - before.map) < 2e-4 &&
      Math.abs(s.ecfWater - before.ecfWater) < 2e-5 &&
      Math.abs(s.serumK - before.serumK) < 2e-5 &&
      Math.abs(s.creatinine - before.creatinine) < 2e-5
    ) {
      break
    }
  }
  return s
}
