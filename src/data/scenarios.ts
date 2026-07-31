import type { Params, SimState } from '../engine/types'

/**
 * Physiological starting points. A scenario changes the *patient*, not the
 * numbers: it sets lesion-level parameters (a weak ventricle, a narrowed renal
 * artery, missing nephrons) and lets the model work out the resulting
 * haemodynamics and labs for itself.
 *
 * `conditionId` links to the researched pathophysiology dataset so the case
 * write-up and the simulation always describe the same disease.
 */

export interface Scenario {
  id: string
  name: string
  /** One-line clinical stem. */
  stem: string
  system: 'cardiac' | 'renal' | 'both'
  severity: 'normal' | 'moderate' | 'severe'
  /** Matches an id in conditions.json where one exists. */
  conditionId?: string
  /** Lesion-level parameter changes. */
  lesion: (p: Params) => void
  /** Optional one-off change to body fluid state (haemorrhage, saline load). */
  bolus?: (s: SimState) => SimState
  /** Minutes to equilibrate before handing the patient over. */
  settleMinutes: number
  /** What the student should be able to explain after playing with it. */
  teachingPoint: string
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'healthy',
    name: 'Healthy adult',
    stem: 'A 24-year-old with no medical history. Baseline for comparison.',
    system: 'both',
    severity: 'normal',
    lesion: () => {},
    settleMinutes: 0,
    teachingPoint:
      'Every hormone sits at 1.0 and sodium excretion exactly matches intake. This is what "in balance" looks like — change one thing and watch which loops move first.',
  },
  {
    id: 'hfref',
    name: 'HFrEF — systolic heart failure',
    stem: '68-year-old with ischaemic cardiomyopathy, orthopnoea and 3 kg weight gain.',
    system: 'cardiac',
    severity: 'severe',
    conditionId: 'hfref',
    lesion: (p) => {
      p.contractilityL = 0.32
      p.contractilityR = 0.75
    },
    settleMinutes: 60 * 24 * 25,
    teachingPoint:
      'The kidney cannot tell the difference between a low cardiac output and a low blood volume. It retains salt and water, which raises filling pressure without fixing forward flow — and the congestion is the result of the compensation, not the failure.',
  },
  {
    id: 'hfpef',
    name: 'HFpEF — diastolic heart failure',
    stem: '74-year-old with long-standing hypertension, dyspnoea on exertion, EF 60%.',
    system: 'cardiac',
    severity: 'moderate',
    conditionId: 'hfpef',
    lesion: (p) => {
      p.diastolicStiffness = 4.5
      p.arterialStiffness = 1.6
    },
    settleMinutes: 60 * 24 * 15,
    teachingPoint:
      'Ejection fraction is normal and the patient is still in heart failure. A stiff ventricle needs a high filling pressure to reach a normal end-diastolic volume, so the congestion arrives with a small ventricle rather than a big one.',
  },
  {
    id: 'cardiogenic-shock',
    name: 'Cardiogenic shock',
    stem: '59-year-old, 6 hours into an anterior STEMI, cold and mottled, lactate 5.2.',
    system: 'cardiac',
    severity: 'severe',
    conditionId: 'cardiogenic-shock',
    lesion: (p) => {
      p.contractilityL = 0.2
      p.contractilityR = 0.6
    },
    settleMinutes: 240,
    teachingPoint:
      'Low output with high filling pressures and high systemic resistance. Every pressor you add raises afterload on a ventricle that already cannot overcome it — which is why the inodilators exist.',
  },
  {
    id: 'hypovolaemic-shock',
    name: 'Haemorrhagic shock',
    stem: '31-year-old after a splenic laceration; 1.5 L blood loss, no resuscitation yet.',
    system: 'both',
    severity: 'severe',
    conditionId: 'hypovolemic-shock',
    lesion: () => {},
    bolus: (s) => ({
      ...s,
      ecfWater: s.ecfWater - 4.0,
      naBody: s.naBody - 140 * 4.0,
    }),
    settleMinutes: 45,
    teachingPoint:
      'Low output, low filling pressures, high resistance — the mirror image of cardiogenic shock. Watch how long mean pressure holds up before it falls: the baroreflex hides the volume loss until it cannot.',
  },
  {
    id: 'septic-shock',
    name: 'Septic shock',
    stem: '71-year-old with pyelonephritis, warm peripheries, BP 78/40 after 2 L of fluid.',
    system: 'both',
    severity: 'severe',
    conditionId: 'septic-shock',
    lesion: (p) => {
      p.arteriolarTone = 0.42
      p.venousTone = 0.72
      p.contractilityL = 0.8
      p.plasmaOncotic = 0.75
    },
    settleMinutes: 180,
    teachingPoint:
      'Distributive shock: cardiac output is high and the patient is still shocked, because resistance has collapsed. This is the one shock state where a high cardiac output does not reassure you.',
  },
  {
    id: 'ckd',
    name: 'Chronic kidney disease, stage 3b–4',
    stem: '63-year-old with diabetic nephropathy; eGFR 34, creatinine 3.6, blood pressure 165/88.',
    system: 'renal',
    severity: 'severe',
    conditionId: 'chronic-kidney-disease',
    lesion: (p) => {
      p.nephronMass = 0.22
      // The hypertension of CKD is not volume alone. Afferent nerve traffic from
      // the diseased kidney raises central sympathetic outflow, the vessels
      // stiffen, and the habitual salt intake now exceeds what a remnant kidney
      // can handle comfortably. Naming those separately is more honest than
      // making the volume loop carry a rise it cannot physically produce.
      p.centralSympathetic = 1.28
      p.arterialStiffness = 1.5
      p.naIntake = 200
    },
    settleMinutes: 60 * 24 * 30,
    teachingPoint:
      'A quarter of the nephrons must excrete the whole salt load, so fractional excretion of sodium climbs several-fold and the pressure needed to achieve balance rises with it. The hypertension of CKD is the kidney bargaining for sodium balance.',
  },
  {
    id: 'renal-artery-stenosis',
    name: 'Bilateral renal artery stenosis',
    stem: '70-year-old smoker, resistant hypertension on three agents, bruit heard in the flank.',
    system: 'renal',
    severity: 'moderate',
    conditionId: 'renal-artery-stenosis',
    lesion: (p) => {
      p.renalArteryStenosis = 0.35
    },
    settleMinutes: 60 * 24 * 40,
    teachingPoint:
      'The kidney regulates pressure by what *it* sees, not by what the arm cuff sees. It raises systemic pressure until its own perfusion is normal again — then give an ACE inhibitor and watch the filtration it was propping up disappear.',
  },
  {
    id: 'primary-aldosteronism',
    name: 'Primary hyperaldosteronism',
    stem: '44-year-old with hypertension and a potassium of 3.0 on no diuretic.',
    system: 'renal',
    severity: 'moderate',
    conditionId: 'primary-hyperaldosteronism',
    lesion: (p) => {
      p.aldoSynthesis = 7
    },
    settleMinutes: 60 * 24 * 20,
    teachingPoint:
      'Hypertension, hypokalaemia, metabolic alkalosis and a suppressed renin. Note what does *not* happen: no oedema, because aldosterone escape stops sodium retention while the hypertension continues.',
  },
  {
    id: 'siadh',
    name: 'SIADH',
    stem: '66-year-old with small cell lung cancer; sodium 129, euvolaemic, inappropriately concentrated urine.',
    system: 'renal',
    severity: 'moderate',
    conditionId: 'siadh',
    lesion: (p) => {
      p.adhAutonomous = 9
      // Intake matters as much as the hormone: SIADH only becomes profoundly
      // hyponatraemic in someone who goes on drinking normally.
      p.waterIntake = 3.0
    },
    settleMinutes: 60 * 24 * 4,
    teachingPoint:
      'ADH release here is autonomous: it ignores plasma osmolality entirely. The kidney concentrates urine it should be diluting, so free water is retained and sodium is diluted — while total body sodium is normal.',
  },
  {
    id: 'central-di',
    name: 'Central diabetes insipidus',
    stem: '28-year-old after pituitary surgery; 9 L of urine a day, sodium 149.',
    system: 'renal',
    severity: 'moderate',
    conditionId: 'central-diabetes-insipidus',
    lesion: (p) => {
      p.adhSecretion = 0
    },
    settleMinutes: 60 * 18,
    teachingPoint:
      'No ADH at all, so the collecting duct stays impermeable however high the osmolality climbs. Compare with the nephrogenic form, where ADH is high and the receptor cannot hear it.',
  },
  {
    id: 'nephrotic',
    name: 'Nephrotic syndrome',
    stem: '35-year-old with periorbital oedema, 6 g/day proteinuria, albumin 1.9.',
    system: 'renal',
    severity: 'moderate',
    conditionId: 'nephrotic-syndrome',
    lesion: (p) => {
      p.plasmaOncotic = 0.55
      p.glomerularBarrier = 0.4
    },
    settleMinutes: 60 * 24 * 10,
    teachingPoint:
      'Losing plasma oncotic pressure does two things at once: it pushes fluid into the interstitium, and it *raises* GFR by removing the force that opposes filtration. Watch the filtration fraction while the oedema forms.',
  },
  {
    id: 'hypertensive-emergency',
    name: 'Hypertensive emergency',
    stem: '52-year-old, BP 232/128, headache and blurred vision, creatinine rising.',
    system: 'both',
    severity: 'severe',
    conditionId: 'hypertensive-emergency',
    lesion: (p) => {
      p.arteriolarTone = 2.1
      p.arterialStiffness = 1.5
      p.naIntake = 260
    },
    settleMinutes: 60 * 8,
    teachingPoint:
      'Above roughly 180 mmHg the afferent arteriole has no constriction left, so systemic pressure reaches the glomerulus directly. Lower it too fast and you fall off the bottom of the autoregulatory range instead.',
  },
  {
    id: 'salt-sensitive-htn',
    name: 'Salt-sensitive hypertension',
    stem: '58-year-old with a high-salt diet and a blunted pressure–natriuresis relationship.',
    system: 'renal',
    severity: 'moderate',
    conditionId: 'essential-hypertension',
    lesion: (p) => {
      p.naIntake = 320
      p.nephronMass = 0.6
      p.aldoSynthesis = 1.6
    },
    settleMinutes: 60 * 24 * 25,
    teachingPoint:
      'A healthy kidney absorbs a doubled salt load with almost no rise in pressure. Shift the renal function curve rightward and the same load now needs a higher pressure to excrete — which is Guyton’s argument for why all chronic hypertension is renal.',
  },
]

export const SCENARIO_BY_ID = new Map(SCENARIOS.map((s) => [s.id, s]))
