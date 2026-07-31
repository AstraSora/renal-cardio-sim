import { describe, expect, test } from 'vitest'
import { defaultParams, defaultState } from './constants'
import { equilibrate, step, strokeVolumeAt } from './model'
import type { Params, SimState } from './types'

/**
 * These are not unit tests of the code; they are physiology tests of the model.
 * Each one asserts a direction (and sometimes a magnitude) that any correct
 * cardiorenal model must produce. If a change to the engine breaks one of
 * these, the engine has become a worse teacher, whatever the code says.
 */

const BASE = equilibrate(defaultParams())

function withParams(mut: (p: Params) => void): Params {
  const p = defaultParams()
  mut(p)
  return p
}

const HOUR = 60
const DAY = 1440

describe('baseline', () => {
  test('normal adult resting values', () => {
    expect(BASE.map).toBeGreaterThan(85)
    expect(BASE.map).toBeLessThan(100)
    expect(BASE.systolic).toBeGreaterThan(105)
    expect(BASE.systolic).toBeLessThan(130)
    expect(BASE.diastolic).toBeGreaterThan(65)
    expect(BASE.diastolic).toBeLessThan(85)
    expect(BASE.hr).toBeGreaterThan(60)
    expect(BASE.hr).toBeLessThan(85)
    expect(BASE.co).toBeGreaterThan(4.5)
    expect(BASE.co).toBeLessThan(5.6)
    expect(BASE.ef).toBeGreaterThan(0.55)
    expect(BASE.cvp).toBeGreaterThan(0)
    expect(BASE.cvp).toBeLessThan(6)
    expect(BASE.pcwp).toBeGreaterThan(5)
    expect(BASE.pcwp).toBeLessThan(12)
    expect(BASE.gfr * 1000).toBeGreaterThan(110)
    expect(BASE.gfr * 1000).toBeLessThan(140)
    expect(BASE.ff).toBeGreaterThan(0.17)
    expect(BASE.ff).toBeLessThan(0.24)
    expect(BASE.feNa).toBeGreaterThan(0.3)
    expect(BASE.feNa).toBeLessThan(1.0)
    expect(BASE.serumNa).toBeGreaterThan(136)
    expect(BASE.serumNa).toBeLessThan(145)
    expect(BASE.serumK).toBeGreaterThan(3.5)
    expect(BASE.serumK).toBeLessThan(5.0)
    expect(BASE.creatinine).toBeGreaterThan(0.7)
    expect(BASE.creatinine).toBeLessThan(1.3)
    expect(BASE.ph).toBeGreaterThan(7.35)
    expect(BASE.ph).toBeLessThan(7.45)
  })

  test('sodium balance is closed: excretion matches intake', () => {
    expect(Math.abs(BASE.unaV - 150)).toBeLessThan(20)
  })
})

describe('haemorrhage and volume', () => {
  test('acute 1 L haemorrhage: ↓CO, ↓CVP, reflex ↑HR, ↑SVR, ↑renin, ↑ADH, ↓urine output', () => {
    const bled: SimState = {
      ...BASE,
      // 1 L of blood ≈ 550 mL plasma ≈ 2.75 L of the ECF pool it is drawn from
      ecfWater: BASE.ecfWater - 2.75,
      naBody: BASE.naBody - 140 * 2.75,
    }
    const s = step(bled, defaultParams(), 10)
    expect(s.co).toBeLessThan(BASE.co)
    expect(s.cvp).toBeLessThan(BASE.cvp)
    expect(s.hr).toBeGreaterThan(BASE.hr)
    expect(s.svr).toBeGreaterThan(BASE.svr)
    expect(s.sympathetic).toBeGreaterThan(BASE.sympathetic)
    expect(s.map).toBeLessThan(BASE.map)

    const later = step(bled, defaultParams(), 6 * HOUR)
    expect(later.renin).toBeGreaterThan(BASE.renin * 1.3)
    expect(later.aldo).toBeGreaterThan(BASE.aldo * 1.2)
    expect(later.adh).toBeGreaterThan(BASE.adh * 1.5)
    expect(later.urineOutput).toBeLessThan(BASE.urineOutput)
    expect(later.feNa).toBeLessThan(BASE.feNa)
    // Prerenal picture: urea retained out of proportion to creatinine
    expect(later.bunCrRatio).toBeGreaterThan(BASE.bunCrRatio)
    expect(later.urineOsm).toBeGreaterThan(BASE.urineOsm)
  })

  test('2 L isotonic saline bolus: ↑CO, ↑CVP, ↓oncotic → ↑GFR, natriuresis, ↓renin', () => {
    const loaded: SimState = {
      ...BASE,
      ecfWater: BASE.ecfWater + 2,
      naBody: BASE.naBody + 154 * 2,
    }
    const s = step(loaded, defaultParams(), 30)
    expect(s.cvp).toBeGreaterThan(BASE.cvp)
    expect(s.co).toBeGreaterThan(BASE.co)
    expect(s.map).toBeGreaterThan(BASE.map)
    expect(s.gfr).toBeGreaterThan(BASE.gfr)
    expect(s.unaV).toBeGreaterThan(BASE.unaV)
    const later = step(loaded, defaultParams(), 4 * HOUR)
    expect(later.renin).toBeLessThan(BASE.renin)
    expect(later.aldo).toBeLessThan(BASE.aldo)
    expect(later.anp).toBeGreaterThan(BASE.anp)
  })

  test('pressure natriuresis has near-infinite gain: doubling salt intake barely moves pressure', () => {
    const highSalt = equilibrate(withParams((p) => (p.naIntake = 300)), 300 * HOUR, BASE)
    expect(highSalt.unaV).toBeGreaterThan(260)
    // A healthy kidney absorbs a doubled salt load with only a small pressure rise.
    expect(highSalt.map - BASE.map).toBeLessThan(8)
    expect(highSalt.map).toBeGreaterThan(BASE.map)
  })
})

describe('diuretics', () => {
  test('loop diuretic: brisk natriuresis, K wasting, contraction alkalosis, isosthenuria, ↑renin', () => {
    const p = withParams((x) => (x.blockTAL = 0.75))
    const acute = step(BASE, p, 90)
    expect(acute.unaV).toBeGreaterThan(BASE.unaV * 3)
    expect(acute.urineOutput).toBeGreaterThan(BASE.urineOutput * 2)
    // Medullary gradient is washed out, so the urine cannot be concentrated
    expect(acute.urineOsm).toBeLessThan(350)

    const chronic = step(BASE, p, 3 * DAY)
    expect(chronic.serumK).toBeLessThan(BASE.serumK - 0.25)
    expect(chronic.hco3).toBeGreaterThan(BASE.hco3 + 1.5)
    expect(chronic.ph).toBeGreaterThan(BASE.ph)
    expect(chronic.renin).toBeGreaterThan(BASE.renin * 1.4)
    expect(chronic.aldo).toBeGreaterThan(BASE.aldo)
    expect(chronic.ecfWater).toBeLessThan(BASE.ecfWater)
    expect(chronic.map).toBeLessThan(BASE.map)
  })

  test('thiazide: weaker natriuresis than a loop, and impairs urinary dilution', () => {
    const loop = step(BASE, withParams((x) => (x.blockTAL = 0.75)), 90)
    const thiazide = step(BASE, withParams((x) => (x.blockDCT = 0.9)), 90)
    expect(thiazide.unaV).toBeGreaterThan(BASE.unaV)
    expect(thiazide.unaV).toBeLessThan(loop.unaV)
    // Cannot make dilute urine — the mechanism of thiazide hyponatraemia
    expect(thiazide.urineOsm).toBeGreaterThan(250)
    const chronic = step(BASE, withParams((x) => (x.blockDCT = 0.9)), 5 * DAY)
    expect(chronic.serumK).toBeLessThan(BASE.serumK)
    expect(chronic.serumNa).toBeLessThan(BASE.serumNa)
  })

  test('acetazolamide: natriuresis with a metabolic acidosis, not an alkalosis', () => {
    const s = step(BASE, withParams((x) => (x.blockPCT = 0.4)), 2 * DAY)
    expect(s.unaV).toBeGreaterThan(BASE.unaV)
    expect(s.hco3).toBeLessThan(BASE.hco3 - 2)
    expect(s.ph).toBeLessThan(BASE.ph)
    // Respiratory compensation must follow Winter's formula
    expect(s.pco2).toBeLessThan(40)
    expect(Math.abs(s.pco2 - (1.5 * s.hco3 + 8))).toBeLessThan(3)
  })

  test('spironolactone: natriuresis with K retention — the opposite of a loop', () => {
    const s = step(BASE, withParams((x) => (x.blockMR = 0.85)), 4 * DAY)
    expect(s.unaV).toBeGreaterThan(BASE.unaV * 0.9)
    expect(s.serumK).toBeGreaterThan(BASE.serumK + 0.2)
    expect(s.hco3).toBeLessThan(BASE.hco3 + 0.5)
  })

  test('amiloride blocks ENaC: K-sparing, and blunts K secretion even with high aldosterone', () => {
    const s = step(BASE, withParams((x) => (x.blockENaC = 0.85)), 3 * DAY)
    expect(s.serumK).toBeGreaterThan(BASE.serumK + 0.15)
  })
})

describe('RAAS pharmacology', () => {
  test('ACE inhibitor: ↓SVR, ↓MAP, ↓aldosterone, ↑K, ↑renin (loss of short-loop feedback)', () => {
    const s = step(BASE, withParams((x) => (x.aceActivity = 0.1)), 2 * DAY)
    expect(s.map).toBeLessThan(BASE.map)
    expect(s.svr).toBeLessThan(BASE.svr)
    // Never abolished: ACE-independent (chymase) generation persists
    expect(s.angII).toBeLessThan(BASE.angII * 0.65)
    expect(s.aldo).toBeLessThan(BASE.aldo)
    expect(s.serumK).toBeGreaterThan(BASE.serumK)
    expect(s.renin).toBeGreaterThan(BASE.renin)
  })

  test('ACE inhibitor dilates the efferent arteriole: ↓filtration fraction', () => {
    const s = step(BASE, withParams((x) => (x.aceActivity = 0.1)), 2 * HOUR)
    expect(s.ff).toBeLessThan(BASE.ff)
  })

  test('ARB reproduces the ACE inhibitor haemodynamics but renin rises further', () => {
    const acei = step(BASE, withParams((x) => (x.aceActivity = 0.1)), 2 * DAY)
    const arb = step(BASE, withParams((x) => (x.at1Availability = 0.12)), 2 * DAY)
    expect(arb.map).toBeLessThan(BASE.map)
    expect(arb.serumK).toBeGreaterThan(BASE.serumK)
    expect(Math.abs(arb.map - acei.map)).toBeLessThan(8)
  })

  test('ACE inhibitor in bilateral renal artery stenosis precipitates acute kidney injury', () => {
    const stenotic = equilibrate(
      withParams((p) => (p.renalArteryStenosis = 0.35)),
      900 * HOUR,
      BASE,
    )
    // Acutely, before volume expansion has restored post-stenotic pressure, the
    // juxtaglomerular apparatus sees a badly underperfused kidney and renin
    // climbs steeply.
    const acute = step(
      BASE,
      withParams((p) => (p.renalArteryStenosis = 0.35)),
      6 * HOUR,
    )
    expect(acute.renin).toBeGreaterThan(BASE.renin * 1.8)

    // Chronically the picture changes. Sodium retention raises systemic pressure
    // until post-stenotic perfusion is nearly normal again, so renin settles back
    // to only modestly raised and the hypertension is sustained by volume. This
    // is the bilateral disease pattern; unilateral stenosis, where the healthy
    // contralateral kidney keeps excreting the salt, stays renin-driven.
    expect(stenotic.renin).toBeGreaterThan(BASE.renin * 1.15)
    expect(stenotic.renin).toBeLessThan(acute.renin)
    expect(stenotic.map).toBeGreaterThan(BASE.map + 6)
    expect(stenotic.ecfWater).toBeGreaterThan(BASE.ecfWater)

    const treated = step(
      stenotic,
      withParams((p) => {
        p.renalArteryStenosis = 0.35
        p.aceActivity = 0.1
      }),
      2 * DAY,
    )
    // The stenotic kidney's GFR depends on ATII-mediated efferent constriction;
    // removing it collapses filtration even though systemic pressure falls.
    expect(treated.gfr).toBeLessThan(stenotic.gfr * 0.9)
    expect(treated.creatinine).toBeGreaterThan(stenotic.creatinine * 1.08)
    expect(treated.map).toBeLessThan(stenotic.map)
  })

  test('primary hyperaldosteronism: hypertension, hypokalaemia, metabolic alkalosis, suppressed renin', () => {
    const s = equilibrate(withParams((p) => (p.aldoSynthesis = 6)), 400 * HOUR, BASE)
    expect(s.map).toBeGreaterThan(BASE.map + 5)
    expect(s.serumK).toBeLessThan(BASE.serumK - 0.4)
    expect(s.hco3).toBeGreaterThan(BASE.hco3 + 1)
    expect(s.renin).toBeLessThan(BASE.renin)
    // Aldosterone escape: sodium is not retained indefinitely, so there is no oedema
    expect(Math.abs(s.unaV - 150)).toBeLessThan(30)
  })
})

describe('cardiac pharmacology and failure', () => {
  test('β-blockade: ↓HR, ↓contractility, ↓CO, ↓renin', () => {
    const s = step(
      BASE,
      withParams((p) => {
        p.betaHRGain = 0.45
        p.betaInoGain = 0.45
      }),
      2 * HOUR,
    )
    expect(s.hr).toBeLessThan(BASE.hr - 10)
    expect(s.co).toBeLessThan(BASE.co)
    expect(s.mvo2).toBeLessThan(BASE.mvo2)
    const later = step(
      BASE,
      withParams((p) => {
        p.betaHRGain = 0.45
        p.betaInoGain = 0.45
      }),
      DAY,
    )
    expect(later.renin).toBeLessThan(BASE.renin)
  })

  test('HFrEF: ↓EF, ↑PCWP with pulmonary congestion, ↑BNP, neurohormonal activation', () => {
    const hf = equilibrate(
      withParams((p) => {
        p.contractilityL = 0.32
      }),
      700 * HOUR,
      BASE,
    )
    expect(hf.ef).toBeLessThan(0.4)
    expect(hf.co).toBeLessThan(BASE.co)
    expect(hf.pcwp).toBeGreaterThan(18)
    expect(hf.lungWater).toBeGreaterThan(1.2)
    expect(hf.bnp).toBeGreaterThan(300)
    expect(hf.edv).toBeGreaterThan(BASE.edv)
    expect(hf.sympathetic).toBeGreaterThan(BASE.sympathetic)
    expect(hf.renin).toBeGreaterThan(BASE.renin)
    expect(hf.aldo).toBeGreaterThan(BASE.aldo)
    expect(hf.ecfWater).toBeGreaterThan(BASE.ecfWater)
    // Hyponatraemia of heart failure: non-osmotic ADH release
    expect(hf.adh).toBeGreaterThan(BASE.adh)
  })

  test('the failing ventricle is far more afterload-sensitive than the normal one', () => {
    // Mechanism, measured directly on the ventricular function relation: at a
    // fixed preload, raising arterial pressure by 30 mmHg costs a failing
    // ventricle a much larger fraction of its stroke volume.
    const pressures = [93, 123]
    const normal = pressures.map((pa) => strokeVolumeAt(8, pa, 1.0))
    const failing = pressures.map((pa) => strokeVolumeAt(8, pa, 0.35))
    const normalLoss = (normal[0] - normal[1]) / normal[0]
    const failingLoss = (failing[0] - failing[1]) / failing[0]
    expect(failingLoss).toBeGreaterThan(normalLoss * 2)

    // And at the whole-system level: unloading a failing ventricle raises its
    // output, while loading it further costs output. This is why vasodilators
    // are therapy in heart failure and why hypertensive crises decompensate it.
    const hfParams = withParams((p) => (p.contractilityL = 0.32))
    const hf = equilibrate(hfParams, 700 * HOUR, BASE)
    expect(step(hf, { ...hfParams, arteriolarTone: 0.7 }, 2 * HOUR).co).toBeGreaterThan(hf.co)
    expect(step(hf, { ...hfParams, arteriolarTone: 1.35 }, 2 * HOUR).co).toBeLessThan(hf.co)
  })

  test('venodilation drops filling pressure more than arterial pressure', () => {
    const s = step(BASE, withParams((p) => (p.venousTone = 0.45)), 30)
    expect(s.pcwp).toBeLessThan(BASE.pcwp)
    expect(s.cvp).toBeLessThan(BASE.cvp)
    const pcwpDrop = (BASE.pcwp - s.pcwp) / BASE.pcwp
    const mapDrop = (BASE.map - s.map) / BASE.map
    expect(pcwpDrop).toBeGreaterThan(mapDrop)
  })

  test('isolated right ventricular failure raises CVP but not PCWP', () => {
    const s = equilibrate(withParams((p) => (p.contractilityR = 0.22)), 200 * HOUR, BASE)
    expect(s.cvp).toBeGreaterThan(BASE.cvp + 4)
    expect(s.pcwp).toBeLessThan(BASE.pcwp)
    expect(s.peripheralEdema).toBeGreaterThan(0)
  })

  test('HFpEF: stiff ventricle raises filling pressure while ejection fraction stays normal', () => {
    const s = equilibrate(withParams((p) => (p.diastolicStiffness = 4.5)), 400 * HOUR, BASE)
    expect(s.ef).toBeGreaterThan(0.5)
    expect(s.pcwp).toBeGreaterThan(BASE.pcwp + 4)
    expect(s.edv).toBeLessThan(BASE.edv)
  })
})

describe('renal and electrolyte disorders', () => {
  test('chronic kidney disease: ↑creatinine, ↑BUN, salt-sensitive hypertension', () => {
    const s = equilibrate(withParams((p) => (p.nephronMass = 0.25)), 500 * HOUR, BASE)
    expect(s.gfr).toBeLessThan(BASE.gfr * 0.5)
    expect(s.creatinine).toBeGreaterThan(2.5)
    expect(s.bun).toBeGreaterThan(BASE.bun * 1.8)
    expect(s.map).toBeGreaterThan(BASE.map)
    // Remaining nephrons must each excrete far more sodium
    expect(s.feNa).toBeGreaterThan(BASE.feNa * 2)
  })

  test('SIADH: euvolaemic hyponatraemia with inappropriately concentrated urine', () => {
    const s = step(BASE, withParams((p) => (p.adhAutonomous = 8)), 3 * DAY)
    expect(s.serumNa).toBeLessThan(BASE.serumNa - 5)
    expect(s.urineOsm).toBeGreaterThan(BASE.urineOsm)
    expect(s.serumOsm).toBeLessThan(BASE.serumOsm)
    expect(s.freeWaterClearance).toBeLessThan(0)
  })

  test('central diabetes insipidus: dilute polyuria and rising serum sodium', () => {
    const s = step(BASE, withParams((p) => (p.adhSecretion = 0)), DAY)
    expect(s.urineOutput).toBeGreaterThan(BASE.urineOutput * 2)
    expect(s.urineOsm).toBeLessThan(120)
    expect(s.serumNa).toBeGreaterThan(BASE.serumNa)
    expect(s.freeWaterClearance).toBeGreaterThan(0)
  })

  test('nephrogenic DI is not corrected by ADH, unlike central DI', () => {
    const nephrogenic = step(BASE, withParams((p) => (p.blockV2 = 0.995)), DAY)
    expect(nephrogenic.urineOsm).toBeLessThan(220)
    expect(nephrogenic.adh).toBeGreaterThan(BASE.adh)
  })

  test('hyperkalaemia widens QRS and prolongs PR; hypokalaemia prolongs QT', () => {
    const hyper = step(
      { ...BASE, kBody: BASE.kBody * 1.6 },
      withParams((p) => (p.kIntake = 200)),
      5,
    )
    expect(hyper.serumK).toBeGreaterThan(5.5)
    expect(hyper.qrsDuration).toBeGreaterThan(BASE.qrsDuration)
    expect(hyper.prInterval).toBeGreaterThan(BASE.prInterval)

    const hypo = step({ ...BASE, kBody: BASE.kBody * 0.6 }, defaultParams(), 5)
    expect(hypo.serumK).toBeLessThan(3.0)
    expect(hypo.qtc).toBeGreaterThan(BASE.qtc)
  })
})

describe('electrophysiology', () => {
  test('Class III K-channel block prolongs QT; Class IC Na block widens QRS', () => {
    const classIII = step(BASE, withParams((p) => (p.blockKChannel = 0.7)), 10)
    expect(classIII.qtc).toBeGreaterThan(BASE.qtc + 40)
    expect(classIII.qrsDuration).toBeCloseTo(BASE.qrsDuration, 0)

    const classIC = step(BASE, withParams((p) => (p.blockNaChannel = 0.7)), 10)
    expect(classIC.qrsDuration).toBeGreaterThan(BASE.qrsDuration + 30)
  })

  test('non-dihydropyridine calcium blockade prolongs PR and slows the heart', () => {
    const s = step(BASE, withParams((p) => (p.blockCaChannel = 0.6)), 10)
    expect(s.prInterval).toBeGreaterThan(BASE.prInterval + 40)
    expect(s.hr).toBeLessThan(BASE.hr)
  })

  test('ivabradine slows the heart without touching contractility or PR', () => {
    const s = step(BASE, withParams((p) => (p.blockFunny = 0.35)), 10)
    expect(s.hr).toBeLessThan(BASE.hr - 5)
    // No direct AV-nodal effect; the few ms of change is the baroreflex, not the drug
    expect(Math.abs(s.prInterval - BASE.prInterval)).toBeLessThan(8)
  })
})

describe('autoregulation', () => {
  test('renal blood flow is defended between 80 and 180 mmHg, and fails outside it', () => {
    const readings = [60, 80, 120, 160, 200].map((target) => {
      // Drive pressure by changing arteriolar tone, then read the kidney
      const scale = 93 / target
      const s = step(BASE, withParams((p) => (p.arteriolarTone = scale)), 20)
      return { map: s.map, rbf: s.rbf, gfr: s.gfr }
    })
    const inRange = readings.filter((r) => r.map >= 80 && r.map <= 180)
    for (const r of inRange) {
      // Autoregulation is good, not perfect — that imperfection is real
      expect(r.rbf).toBeGreaterThan(0.8)
      expect(r.rbf).toBeLessThan(1.45)
    }
    const low = readings[0]
    if (low.map < 80) expect(low.rbf).toBeLessThan(1.0)
  })
})

describe('numerical integrity', () => {
  test('no NaN or Infinity under extreme combined insults', () => {
    const extreme = withParams((p) => {
      p.contractilityL = 0.15
      p.contractilityR = 0.2
      p.nephronMass = 0.1
      p.blockTAL = 0.95
      p.aceActivity = 0.05
      p.arteriolarTone = 0.4
      p.naIntake = 500
      p.adhSecretion = 8
      p.renalArteryStenosis = 0.8
    })
    const s = step(BASE, extreme, 5 * DAY)
    for (const [k, v] of Object.entries(s)) {
      if (typeof v === 'number') expect(Number.isFinite(v), `${k} is ${v}`).toBe(true)
    }
  })

  test('step size does not change the answer', () => {
    const p = withParams((x) => (x.blockTAL = 0.6))
    const coarse = step(BASE, p, 6 * HOUR)
    let fine = BASE
    for (let i = 0; i < 36; i++) fine = step(fine, p, 10)
    expect(fine.map).toBeCloseTo(coarse.map, 0)
    expect(fine.serumK).toBeCloseTo(coarse.serumK, 1)
    expect(fine.ecfWater).toBeCloseTo(coarse.ecfWater, 1)
  })

  test('a state left alone does not drift', () => {
    const s = step(BASE, defaultParams(), 2 * DAY)
    expect(Math.abs(s.map - BASE.map)).toBeLessThan(1.5)
    expect(Math.abs(s.serumNa - BASE.serumNa)).toBeLessThan(1)
    expect(Math.abs(s.serumK - BASE.serumK)).toBeLessThan(0.2)
  })
})

test('default state is self-consistent with the equilibrated baseline', () => {
  const d = defaultState()
  expect(Math.abs(d.map - BASE.map)).toBeLessThan(6)
  expect(Math.abs(d.gfr - BASE.gfr)).toBeLessThan(0.02)
})

describe('drug combinations', () => {
  test('the "triple whammy": NSAID + ACE inhibitor + diuretic squeezes the glomerulus from both ends', () => {
    const nsaidOnly = step(BASE, withParams((p) => (p.afferentTone = 1.55)), 2 * DAY)
    const aceiOnly = step(BASE, withParams((p) => (p.aceActivity = 0.09)), 2 * DAY)
    const all = step(
      BASE,
      withParams((p) => {
        p.afferentTone = 1.55
        p.aceActivity = 0.09
        p.blockTAL = 0.7
      }),
      2 * DAY,
    )
    // Each alone lowers GFR somewhat; together they take more than either does
    expect(nsaidOnly.gfr).toBeLessThan(BASE.gfr)
    expect(aceiOnly.gfr).toBeLessThan(BASE.gfr)
    expect(all.gfr).toBeLessThan(Math.min(nsaidOnly.gfr, aceiOnly.gfr))
    expect(all.creatinine).toBeGreaterThan(BASE.creatinine * 1.2)
  })

  test('desmopressin corrects central but not nephrogenic diabetes insipidus', () => {
    const centralDI = withParams((p) => (p.adhSecretion = 0))
    const treatedCentral = step(BASE, { ...centralDI, adhAutonomous: 3.5 }, 12 * HOUR)
    const untreatedCentral = step(BASE, centralDI, 12 * HOUR)
    expect(treatedCentral.urineOsm).toBeGreaterThan(untreatedCentral.urineOsm * 2)
    expect(treatedCentral.urineOutput).toBeLessThan(untreatedCentral.urineOutput)

    // Nephrogenic: the receptor cannot hear the hormone, so replacing it does nothing
    const nephrogenic = withParams((p) => (p.blockV2 = 0.995))
    const treatedNephro = step(BASE, { ...nephrogenic, adhAutonomous: 3.5 }, 12 * HOUR)
    const untreatedNephro = step(BASE, nephrogenic, 12 * HOUR)
    expect(treatedNephro.urineOsm).toBeLessThan(untreatedNephro.urineOsm * 1.5)
  })

  test('insulin shifts potassium into cells; with failing kidneys it rebounds', () => {
    const hyperK = { ...BASE, kBody: BASE.kBody * 1.5 }
    const shifted = step(hyperK, withParams((p) => (p.kShiftIn = 42)), 45)
    const untreated = step(hyperK, defaultParams(), 45)
    expect(shifted.serumK).toBeLessThan(untreated.serumK - 0.5)

    // The potassium moved, it did not leave: total body potassium is the same as
    // in the untreated arm, to within what the kidney excreted in 45 minutes.
    expect(Math.abs(shifted.kBody - untreated.kBody)).toBeLessThan(2)
    expect(shifted.kShifted).toBeGreaterThan(20)

    // So when the kidney cannot excrete it, the shift wears off and the level
    // climbs straight back — which is why a shift alone is never the definitive
    // treatment for hyperkalaemia.
    const anuric = withParams((p) => (p.nephronMass = 0.05))
    const ckdShifted = step(hyperK, { ...anuric, kShiftIn: 42 }, 45)
    const ckdRebound = step(ckdShifted, anuric, 8 * HOUR)
    expect(ckdRebound.serumK).toBeGreaterThan(ckdShifted.serumK)
  })
})
