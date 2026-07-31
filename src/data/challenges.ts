import type { Params } from '../engine/types'

/**
 * Predict-then-reveal challenges.
 *
 * Nothing here stores an answer. The student commits to a direction, the
 * simulation then actually runs the intervention on the actual patient, and the
 * model's own output is the mark scheme. That means a challenge cannot drift out
 * of step with the engine, and the explanation is about mechanism rather than
 * about a remembered arrow.
 */

export type Direction = 'up' | 'down' | 'same'

export interface Challenge {
  id: string
  title: string
  /** Which scenario to load the patient from. */
  scenarioId: string
  /** Clinical framing shown before the student predicts. */
  stem: string
  /** What is being done. */
  intervention: string
  /** How the intervention changes the parameters. */
  apply: (p: Params) => void
  /** Simulated minutes to run before reading the result. */
  runMinutes: number
  /** Metric keys (from ranges.ts) the student must predict. */
  predict: string[]
  /** Mechanistic explanation revealed afterwards. */
  explanation: string
  /** The single idea being tested. */
  bigIdea: string
  difficulty: 1 | 2 | 3
}

export const CHALLENGES: Challenge[] = [
  {
    id: 'loop-in-hf',
    title: 'A loop diuretic in decompensated heart failure',
    scenarioId: 'hfref',
    stem: 'Your HFrEF patient is congested: wedge pressure high, lungs wet, weight up 3 kg.',
    intervention: 'Give IV furosemide 80 mg.',
    apply: (p) => {
      p.blockTAL = 0.88
      p.venousTone *= 0.86
    },
    runMinutes: 60 * 18,
    predict: ['pcwp', 'co', 'serumK', 'creatinine', 'hco3'],
    explanation:
      'Blocking NKCC2 dumps sodium and water, so filling pressure and lung water fall fast — helped in the first minutes by prostaglandin-mediated venodilation, before any urine appears. Cardiac output does not improve, and with brisk diuresis it falls: the failing ventricle sits on the flat part of the Frank–Starling curve, so you can take a great deal of preload away before output changes, and then you take away too much. You are treating congestion, not output. More sodium reaching the collecting duct with a rising aldosterone drives potassium out, and volume contraction with the same aldosterone generates a metabolic alkalosis. Creatinine barely moves, and may even improve: relieving venous congestion lowers renal venous pressure and helps filtration, which offsets the volume loss. Decongestion often improves kidney function before over-diuresis starts to harm it.',
    bigIdea:
      'Diuretics fix congestion, not forward flow. On the flat part of the Starling curve you can unload a ventricle a long way before output changes.',
    difficulty: 1,
  },
  {
    id: 'acei-in-ras',
    title: 'An ACE inhibitor in bilateral renal artery stenosis',
    scenarioId: 'renal-artery-stenosis',
    stem: 'Resistant hypertension, flank bruit, and a renin that is only modestly raised because volume has taken over.',
    intervention: 'Start lisinopril 40 mg.',
    apply: (p) => {
      p.aceActivity = 0.09
    },
    runMinutes: 60 * 24 * 7,
    predict: ['map', 'gfr', 'creatinine', 'ff', 'serumK'],
    explanation:
      'Angiotensin II holds the efferent arteriole tight, and behind a stenosis that is the only thing keeping glomerular capillary pressure — and therefore filtration — up. Remove it and the efferent dilates, Pgc falls, and GFR collapses even though systemic pressure has improved. Filtration fraction falls with it, which is the fingerprint of efferent dilation. Potassium rises because aldosterone has gone.',
    bigIdea:
      'When the kidney is being propped up by angiotensin II, the drug that lowers the blood pressure is the same drug that takes the filtration away.',
    difficulty: 3,
  },
  {
    id: 'phenylephrine',
    title: 'Pure α1 agonism',
    scenarioId: 'healthy',
    stem: 'A healthy volunteer with an intact baroreflex.',
    intervention: 'Infuse phenylephrine.',
    apply: (p) => {
      p.arteriolarTone *= 1.6
      p.venousTone *= 1.35
      p.afferentTone *= 1.3
    },
    runMinutes: 20,
    predict: ['map', 'hr', 'svr', 'co'],
    explanation:
      'Phenylephrine has no cardiac action at all — it constricts. Mean pressure rises, and the carotid sinus and aortic arch baroreceptors respond by withdrawing sympathetic tone and raising vagal tone, so the heart *slows*. That reflex bradycardia is the whole point of the classic experiment: the heart rate change is not the drug, it is the reflex.',
    bigIdea:
      'A drug with no chronotropic action can still change heart rate — through the baroreflex. Always ask what the reflex is doing.',
    difficulty: 1,
  },
  {
    id: 'thiazide-sodium',
    title: 'Why a thiazide causes hyponatraemia',
    scenarioId: 'healthy',
    stem: 'A 72-year-old is started on a thiazide for hypertension.',
    intervention: 'Give hydrochlorothiazide 50 mg for five days.',
    apply: (p) => {
      p.blockDCT = 0.9
    },
    runMinutes: 60 * 24 * 5,
    predict: ['serumNa', 'serumK', 'urineOsm', 'map'],
    explanation:
      'The distal convoluted tubule is the cortical diluting segment: it removes solute from tubular fluid that is already free of water. Block it and the kidney loses the ability to make maximally dilute urine, so ingested free water is retained and sodium falls. Contrast the loop diuretic, which wrecks the medullary gradient and therefore impairs *concentration* — which is why loops are much less likely to cause hyponatraemia.',
    bigIdea:
      'Thiazides impair dilution; loops impair concentration. That single difference explains their opposite effects on serum sodium.',
    difficulty: 2,
  },
  {
    id: 'spiro-vs-loop',
    title: 'Spironolactone instead of a loop',
    scenarioId: 'healthy',
    stem: 'Two diuretics, opposite effects on the same electrolyte.',
    intervention: 'Give spironolactone 25 mg for two days.',
    apply: (p) => {
      p.blockMR = 0.57
    },
    runMinutes: 60 * 24 * 2,
    predict: ['serumK', 'hco3', 'map', 'feNa'],
    explanation:
      'Aldosterone puts ENaC and ROMK into the principal cell: sodium in, potassium and protons out. Block the receptor and all three reverse — fractional sodium excretion rises, potassium is retained, and distal proton secretion falls, so bicarbonate goes down rather than up. That is the mirror image of the hypokalaemic metabolic alkalosis a loop or a thiazide produces, and it is why the two are so often prescribed together. Blood pressure drifts down only slightly at this dose in someone who started normotensive — but part of even that fall is not natriuresis at all, because mineralocorticoid receptors in the vessel wall contribute to vascular tone directly.',
    bigIdea:
      'Follow the principal cell. Whatever aldosterone does to sodium, potassium and acid, blocking it does the opposite.',
    difficulty: 2,
  },
  {
    id: 'beta-blocker-hf',
    title: 'A β-blocker in stable heart failure',
    scenarioId: 'hfref',
    stem: 'Compensated HFrEF, already on an ACE inhibitor and a diuretic.',
    intervention: 'Start metoprolol 100 mg.',
    apply: (p) => {
      p.betaHRGain *= 0.42
      p.betaInoGain *= 0.45
    },
    runMinutes: 60 * 12,
    predict: ['hr', 'co', 'map', 'ef'],
    explanation:
      'Acutely a β-blocker does exactly what you would fear: it slows the heart, reduces contractility, and drops both ejection fraction and cardiac output in a ventricle that is already struggling. That is why you never start one during decompensation, and why the dose is titrated slowly once the patient is dry. The benefit belongs to a different timescale entirely — reduced myocardial oxygen demand, suppressed juxtaglomerular renin release, and reverse remodelling over months. Two things worth noticing in the simulator. Filling pressure barely changes, because the slower rate gives the ventricle longer to fill and that offsets the weaker contraction. And renin often *rises* here rather than falls: β1 blockade suppresses its release, but the fall in perfusion pressure stimulates the renal baroreceptor harder, and over a few hours that wins.',
    bigIdea:
      'Acute haemodynamics and chronic outcome can point in opposite directions. The simulator shows you the first; the trials show you the second.',
    difficulty: 3,
  },
  {
    id: 'saline-bolus',
    title: 'Two litres of normal saline',
    scenarioId: 'healthy',
    stem: 'A healthy adult receives a rapid 2 L crystalloid bolus.',
    intervention: 'Infuse 2 L of isotonic saline, then wait four hours.',
    apply: () => {},
    runMinutes: 60 * 4,
    predict: ['cvp', 'co', 'gfr', 'feNa'],
    explanation:
      'Volume expansion raises filling pressure and, through Frank–Starling, cardiac output. It also *dilutes plasma protein*, which lowers the oncotic pressure opposing glomerular filtration — so GFR rises for a reason that has nothing to do with blood pressure. Renin and aldosterone are suppressed, natriuretic peptides rise, and fractional sodium excretion climbs to get rid of the load.',
    bigIdea:
      'GFR is set by Starling forces, not by blood pressure. Dilute the plasma protein and you filter more at the same pressure.',
    difficulty: 2,
  },
  {
    id: 'sglt2-dip',
    title: 'The early GFR dip with an SGLT2 inhibitor',
    scenarioId: 'ckd',
    stem: 'A patient with CKD stage 4 is started on an SGLT2 inhibitor. Ten days later the creatinine has risen and someone wants to stop the drug.',
    intervention: 'Start empagliflozin.',
    apply: (p) => {
      p.blockPCT = 0.028
      p.osmoticLoad += 0.07
    },
    runMinutes: 60 * 24 * 10,
    predict: ['gfr', 'creatinine', 'feNa', 'urine'],
    explanation:
      'Blocking proximal sodium-glucose cotransport sends more sodium past the macula densa. The macula densa reads that as too much filtration and constricts the afferent arteriole — tubuloglomerular feedback doing exactly what it should. GFR dips and creatinine rises, and this is the *desired* effect: the hyperfiltration that damages remnant nephrons is being relieved. Nothing in the model was told to do this; it falls out of the feedback loop.',
    bigIdea:
      'A rising creatinine is not always injury. Here it is the restoration of a feedback loop that had been switched off.',
    difficulty: 3,
  },
  {
    id: 'nitro-preload',
    title: 'Nitroglycerin in flash pulmonary oedema',
    scenarioId: 'hfref',
    stem: 'Acutely breathless, wedge pressure 35, sitting bolt upright.',
    intervention: 'Start a nitroglycerin infusion.',
    apply: (p) => {
      p.venousTone *= 0.42
      p.arteriolarTone *= 0.9
    },
    runMinutes: 45,
    predict: ['pcwp', 'cvp', 'map', 'co'],
    explanation:
      'Nitrates act on veins far more than on arteries. Venodilation moves blood into the unstressed capacitance reservoir, so filling pressure falls sharply while mean arterial pressure moves comparatively little — which is exactly what you want when the problem is a wet lung rather than a low output. Push the dose and the arterial effect appears too, and the pressure follows.',
    bigIdea:
      'Preload and afterload are separately drugable. Knowing which vessel a vasodilator prefers tells you which one you are treating.',
    difficulty: 2,
  },
  {
    id: 'siadh-fix',
    title: 'Treating SIADH',
    scenarioId: 'siadh',
    stem: 'Sodium 122, euvolaemic, urine osmolality inappropriately high.',
    intervention: 'Give tolvaptan, a V2 receptor antagonist.',
    apply: (p) => {
      p.blockV2 = 0.92
    },
    runMinutes: 60 * 24 * 2,
    predict: ['serumNa', 'urineOsm', 'urine', 'map'],
    explanation:
      'ADH acts on the V2 receptor to insert aquaporin-2 into the collecting duct. Block the receptor and the duct becomes impermeable to water however much ADH is circulating — free water is excreted, urine osmolality falls, and sodium corrects. Note the urine volume rises without sodium loss: this is an aquaretic, not a diuretic, which is why it corrects sodium instead of dropping it further.',
    bigIdea:
      'Water and sodium are separate problems. An aquaretic removes water alone; a diuretic removes salt and water together.',
    difficulty: 2,
  },
]
