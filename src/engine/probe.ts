/* Dev probe: prints the model's resting operating point. Run with `npx vitest run`. */
import { defaultParams } from './constants'
import { equilibrate } from './model'

export function probe() {
  const p = defaultParams()
  const s = equilibrate(p)
  return {
    map: s.map.toFixed(1),
    bp: `${s.systolic.toFixed(0)}/${s.diastolic.toFixed(0)}`,
    hr: s.hr.toFixed(0),
    co: s.co.toFixed(2),
    sv: (s.svLeft * 1000).toFixed(0),
    ef: (s.ef * 100).toFixed(0),
    edv: (s.edv * 1000).toFixed(0),
    cvp: s.cvp.toFixed(1),
    pcwp: s.pcwp.toFixed(1),
    pa: s.paMean.toFixed(1),
    bv: s.bloodVolume.toFixed(2),
    ecf: s.ecfWater.toFixed(2),
    gfr: (s.gfr * 1000).toFixed(0),
    rbf: (s.rbf * 1000).toFixed(0),
    ff: (s.ff * 100).toFixed(1),
    pgc: s.pgc.toFixed(1),
    feNa: s.feNa.toFixed(2),
    unaV: s.unaV.toFixed(0),
    uo: s.urineOutput.toFixed(2),
    uosm: s.urineOsm.toFixed(0),
    na: s.serumNa.toFixed(1),
    k: s.serumK.toFixed(2),
    hco3: s.hco3.toFixed(1),
    ph: s.ph.toFixed(3),
    cr: s.creatinine.toFixed(2),
    bun: s.bun.toFixed(0),
    renin: s.renin.toFixed(2),
    angII: s.angII.toFixed(2),
    aldo: s.aldo.toFixed(2),
    adh: s.adh.toFixed(2),
    symp: s.sympathetic.toFixed(2),
    bnp: s.bnp.toFixed(0),
  }
}
