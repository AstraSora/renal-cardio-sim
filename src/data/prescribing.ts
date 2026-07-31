import type { Params } from '../engine/types'

/**
 * How each drug acts on the simulation's *parameters*.
 *
 * This file is deliberately separate from the pharmacology content in
 * /research: that describes what a drug does in words, this states it
 * mechanistically in the model's own variables. Everything here is a receptor,
 * transporter or channel action — never a shortcut like "lowers blood
 * pressure". Blood pressure is something the model works out for itself, and if
 * a drug lowered it by fiat the simulator would stop being able to teach why.
 *
 * `dose` runs 0–1 and scales the effect between none and the maximum
 * therapeutic action. Effects compose multiplicatively, so combinations behave
 * sensibly without special-casing.
 */

export type DrugCategory =
  | 'diuretic'
  | 'raas'
  | 'vasodilator'
  | 'sympatholytic'
  | 'calcium-blocker'
  | 'inotrope'
  | 'vasopressor'
  | 'antiarrhythmic'
  | 'other'

export interface Prescribable {
  /** Matches the `id` in the researched drug dataset. */
  id: string
  name: string
  category: DrugCategory
  /** One-line mechanistic hook shown on the tray card. */
  hook: string
  /** Dose steps offered in the UI, low → high. */
  doses: { label: string; dose: number }[]
  /** Minutes to reach full effect — governs how the transient looks. */
  onsetMin: number
  apply: (p: Params, dose: number) => void
}

/** Scale a multiplier between 1 (no effect) and `full` by dose. */
const mul = (full: number, dose: number) => 1 + (full - 1) * dose

const STANDARD = [
  { label: 'Low', dose: 0.4 },
  { label: 'Standard', dose: 0.75 },
  { label: 'High', dose: 1 },
]

export const PRESCRIBABLE: Prescribable[] = [
  // ---------------------------------------------------------------- diuretics
  {
    id: 'furosemide',
    name: 'Furosemide',
    category: 'diuretic',
    hook: 'Blocks NKCC2 in the thick ascending limb',
    doses: [
      { label: '20 mg', dose: 0.35 },
      { label: '40 mg', dose: 0.6 },
      { label: '80 mg IV', dose: 0.85 },
    ],
    onsetMin: 20,
    apply: (p, d) => {
      p.blockTAL = Math.max(p.blockTAL, 0.88 * d)
      // Prostaglandin-mediated venodilation precedes the diuresis, which is why
      // IV furosemide relieves pulmonary oedema before any urine appears.
      p.venousTone *= mul(0.86, d)
    },
  },
  {
    id: 'bumetanide',
    name: 'Bumetanide',
    category: 'diuretic',
    hook: 'Loop diuretic — ~40× more potent than furosemide by weight',
    doses: [
      { label: '0.5 mg', dose: 0.4 },
      { label: '1 mg', dose: 0.7 },
      { label: '2 mg', dose: 0.9 },
    ],
    onsetMin: 20,
    apply: (p, d) => {
      p.blockTAL = Math.max(p.blockTAL, 0.88 * d)
      p.venousTone *= mul(0.88, d)
    },
  },
  {
    id: 'ethacrynic-acid',
    name: 'Ethacrynic acid',
    category: 'diuretic',
    hook: 'Loop diuretic that is not a sulfonamide — the sulfa-allergy option',
    doses: STANDARD,
    onsetMin: 25,
    apply: (p, d) => {
      p.blockTAL = Math.max(p.blockTAL, 0.85 * d)
    },
  },
  {
    id: 'hydrochlorothiazide',
    name: 'Hydrochlorothiazide',
    category: 'diuretic',
    hook: 'Blocks the Na–Cl cotransporter in the distal convoluted tubule',
    doses: [
      { label: '12.5 mg', dose: 0.4 },
      { label: '25 mg', dose: 0.7 },
      { label: '50 mg', dose: 0.95 },
    ],
    onsetMin: 90,
    apply: (p, d) => {
      p.blockDCT = Math.max(p.blockDCT, 0.9 * d)
    },
  },
  {
    id: 'chlorthalidone',
    name: 'Chlorthalidone',
    category: 'diuretic',
    hook: 'Thiazide-like, much longer acting than hydrochlorothiazide',
    doses: STANDARD,
    onsetMin: 120,
    apply: (p, d) => {
      p.blockDCT = Math.max(p.blockDCT, 0.92 * d)
    },
  },
  {
    id: 'metolazone',
    name: 'Metolazone',
    category: 'diuretic',
    hook: 'Thiazide-like; still works at low GFR, used to break loop resistance',
    doses: STANDARD,
    onsetMin: 90,
    apply: (p, d) => {
      p.blockDCT = Math.max(p.blockDCT, 0.92 * d)
    },
  },
  {
    id: 'acetazolamide',
    name: 'Acetazolamide',
    category: 'diuretic',
    hook: 'Inhibits carbonic anhydrase — proximal HCO₃⁻ wasting',
    doses: STANDARD,
    onsetMin: 45,
    apply: (p, d) => {
      p.blockPCT = Math.max(p.blockPCT, 0.4 * d)
      p.bicarbDrift -= 55 * d
    },
  },
  {
    id: 'mannitol',
    name: 'Mannitol',
    category: 'diuretic',
    hook: 'Freely filtered, not reabsorbed — holds water in the tubule',
    doses: STANDARD,
    onsetMin: 15,
    apply: (p, d) => {
      p.osmoticLoad += 2.4 * d
      // Expands the intravascular space before it diureses, which is exactly why
      // it can precipitate pulmonary oedema in heart failure.
      p.venousTone *= mul(1.08, d)
    },
  },
  {
    id: 'spironolactone',
    name: 'Spironolactone',
    category: 'diuretic',
    hook: 'Blocks the mineralocorticoid receptor in principal cells',
    doses: [
      { label: '12.5 mg', dose: 0.35 },
      { label: '25 mg', dose: 0.65 },
      { label: '50 mg', dose: 0.9 },
    ],
    onsetMin: 240,
    apply: (p, d) => {
      p.blockMR = Math.max(p.blockMR, 0.88 * d)
    },
  },
  {
    id: 'eplerenone',
    name: 'Eplerenone',
    category: 'diuretic',
    hook: 'Selective MR antagonist — no antiandrogen effect',
    doses: STANDARD,
    onsetMin: 240,
    apply: (p, d) => {
      p.blockMR = Math.max(p.blockMR, 0.85 * d)
    },
  },
  {
    id: 'amiloride',
    name: 'Amiloride',
    category: 'diuretic',
    hook: 'Blocks ENaC directly — K-sparing without touching the MR',
    doses: STANDARD,
    onsetMin: 120,
    apply: (p, d) => {
      p.blockENaC = Math.max(p.blockENaC, 0.88 * d)
    },
  },
  {
    id: 'triamterene',
    name: 'Triamterene',
    category: 'diuretic',
    hook: 'ENaC blocker, like amiloride',
    doses: STANDARD,
    onsetMin: 120,
    apply: (p, d) => {
      p.blockENaC = Math.max(p.blockENaC, 0.82 * d)
    },
  },
  {
    id: 'tolvaptan',
    name: 'Tolvaptan',
    category: 'diuretic',
    hook: 'V2 receptor antagonist — a pure aquaretic',
    doses: STANDARD,
    onsetMin: 90,
    apply: (p, d) => {
      p.blockV2 = Math.max(p.blockV2, 0.92 * d)
    },
  },
  {
    id: 'conivaptan',
    name: 'Conivaptan',
    category: 'diuretic',
    hook: 'Mixed V1a/V2 antagonist, IV',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.blockV2 = Math.max(p.blockV2, 0.9 * d)
      p.arteriolarTone *= mul(0.94, d)
    },
  },
  {
    id: 'demeclocycline',
    name: 'Demeclocycline',
    category: 'diuretic',
    hook: 'Induces a nephrogenic DI — used for chronic SIADH',
    doses: STANDARD,
    onsetMin: 720,
    apply: (p, d) => {
      p.blockV2 = Math.max(p.blockV2, 0.62 * d)
    },
  },
  {
    id: 'empagliflozin',
    name: 'Empagliflozin',
    category: 'diuretic',
    hook: 'Blocks SGLT2 — glycosuric, natriuretic, restores tubuloglomerular feedback',
    doses: STANDARD,
    onsetMin: 120,
    apply: (p, d) => {
      p.blockPCT = Math.max(p.blockPCT, 0.055 * d)
      p.osmoticLoad += 0.15 * d
      // No explicit GFR term: extra sodium reaching the macula densa constricts
      // the afferent arteriole through tubuloglomerular feedback, and the
      // characteristic early dip in GFR falls out of the model on its own.
    },
  },

  // --------------------------------------------------------------------- RAAS
  {
    id: 'lisinopril',
    name: 'Lisinopril',
    category: 'raas',
    hook: 'Inhibits ACE — less angiotensin II, more bradykinin',
    doses: [
      { label: '5 mg', dose: 0.4 },
      { label: '10 mg', dose: 0.7 },
      { label: '40 mg', dose: 1 },
    ],
    onsetMin: 60,
    apply: (p, d) => {
      p.aceActivity *= mul(0.09, d)
    },
  },
  {
    id: 'enalapril',
    name: 'Enalapril',
    category: 'raas',
    hook: 'ACE inhibitor (prodrug — enalaprilat is the active form)',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.aceActivity *= mul(0.1, d)
    },
  },
  {
    id: 'captopril',
    name: 'Captopril',
    category: 'raas',
    hook: 'Short-acting ACE inhibitor; the sulfhydryl group drives its adverse effects',
    doses: STANDARD,
    onsetMin: 30,
    apply: (p, d) => {
      p.aceActivity *= mul(0.12, d)
    },
  },
  {
    id: 'losartan',
    name: 'Losartan',
    category: 'raas',
    hook: 'Blocks the AT1 receptor — no bradykinin accumulation, so no cough',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.at1Availability *= mul(0.12, d)
      // Uricosuric at the URAT1 transporter — unique among the ARBs
    },
  },
  {
    id: 'valsartan',
    name: 'Valsartan',
    category: 'raas',
    hook: 'AT1 receptor blocker',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.at1Availability *= mul(0.12, d)
    },
  },
  {
    id: 'aliskiren',
    name: 'Aliskiren',
    category: 'raas',
    hook: 'Direct renin inhibitor — blocks the rate-limiting step',
    doses: STANDARD,
    onsetMin: 90,
    apply: (p, d) => {
      p.reninRelease *= mul(0.15, d)
    },
  },
  {
    id: 'sacubitril-valsartan',
    name: 'Sacubitril / valsartan',
    category: 'raas',
    hook: 'Neprilysin inhibitor + ARB — natriuretic peptides survive longer',
    doses: STANDARD,
    onsetMin: 90,
    apply: (p, d) => {
      p.at1Availability *= mul(0.15, d)
      // Neprilysin also degrades bradykinin, so pairing it with an ACE inhibitor
      // rather than an ARB carries an unacceptable angio-oedema risk.
      p.neprilysinActivity *= mul(0.25, d)
    },
  },

  // -------------------------------------------------------------- vasodilators
  {
    id: 'hydralazine',
    name: 'Hydralazine',
    category: 'vasodilator',
    hook: 'Direct arteriolar dilator — afterload only',
    doses: STANDARD,
    onsetMin: 30,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.58, d)
    },
  },
  {
    id: 'minoxidil',
    name: 'Minoxidil',
    category: 'vasodilator',
    hook: 'Opens K⁺ channels — powerful arteriolar dilator',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.48, d)
    },
  },
  {
    id: 'nitroglycerin',
    name: 'Nitroglycerin',
    category: 'vasodilator',
    hook: 'NO donor, veins ≫ arteries — drops preload',
    doses: STANDARD,
    onsetMin: 5,
    apply: (p, d) => {
      p.venousTone *= mul(0.42, d)
      p.arteriolarTone *= mul(0.9, d)
    },
  },
  {
    id: 'isosorbide-dinitrate',
    name: 'Isosorbide dinitrate',
    category: 'vasodilator',
    hook: 'Long-acting nitrate — venodilator',
    doses: STANDARD,
    onsetMin: 30,
    apply: (p, d) => {
      p.venousTone *= mul(0.5, d)
      p.arteriolarTone *= mul(0.93, d)
    },
  },
  {
    id: 'nitroprusside',
    name: 'Nitroprusside',
    category: 'vasodilator',
    hook: 'Balanced arterial and venous dilator — watch for cyanide',
    doses: STANDARD,
    onsetMin: 2,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.52, d)
      p.venousTone *= mul(0.58, d)
    },
  },
  {
    id: 'fenoldopam',
    name: 'Fenoldopam',
    category: 'vasodilator',
    hook: 'D1 agonist — dilates systemic and renal arterioles',
    doses: STANDARD,
    onsetMin: 10,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.68, d)
      p.afferentTone *= mul(0.78, d)
    },
  },
  {
    id: 'nesiritide',
    name: 'Nesiritide',
    category: 'vasodilator',
    hook: 'Recombinant BNP — vasodilates and promotes natriuresis',
    doses: STANDARD,
    onsetMin: 15,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.78, d)
      p.venousTone *= mul(0.7, d)
      p.afferentTone *= mul(0.88, d)
      p.blockENaC = Math.max(p.blockENaC, 0.2 * d)
    },
  },

  // ------------------------------------------------------------ sympatholytics
  {
    id: 'metoprolol',
    name: 'Metoprolol',
    category: 'sympatholytic',
    hook: 'β1-selective blocker',
    doses: [
      { label: '25 mg', dose: 0.4 },
      { label: '50 mg', dose: 0.7 },
      { label: '100 mg', dose: 1 },
    ],
    onsetMin: 45,
    apply: (p, d) => {
      p.betaHRGain *= mul(0.42, d)
      p.betaInoGain *= mul(0.45, d)
    },
  },
  {
    id: 'atenolol',
    name: 'Atenolol',
    category: 'sympatholytic',
    hook: 'β1-selective, renally cleared',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.betaHRGain *= mul(0.45, d)
      p.betaInoGain *= mul(0.48, d)
    },
  },
  {
    id: 'esmolol',
    name: 'Esmolol',
    category: 'sympatholytic',
    hook: 'Ultra-short-acting β1 blocker — titratable by the minute',
    doses: STANDARD,
    onsetMin: 3,
    apply: (p, d) => {
      p.betaHRGain *= mul(0.4, d)
      p.betaInoGain *= mul(0.45, d)
    },
  },
  {
    id: 'propranolol',
    name: 'Propranolol',
    category: 'sympatholytic',
    hook: 'Non-selective β blocker — β2 blockade too',
    doses: STANDARD,
    onsetMin: 45,
    apply: (p, d) => {
      p.betaHRGain *= mul(0.4, d)
      p.betaInoGain *= mul(0.42, d)
      // Unopposed α1 tone once β2-mediated vasodilation is removed
      p.arteriolarTone *= mul(1.08, d)
    },
  },
  {
    id: 'carvedilol',
    name: 'Carvedilol',
    category: 'sympatholytic',
    hook: 'Non-selective β blocker with α1 blockade',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.betaHRGain *= mul(0.48, d)
      p.betaInoGain *= mul(0.5, d)
      p.alphaVascGain *= mul(0.68, d)
    },
  },
  {
    id: 'labetalol',
    name: 'Labetalol',
    category: 'sympatholytic',
    hook: 'β blockade with prominent α1 blockade — safe in pregnancy',
    doses: STANDARD,
    onsetMin: 15,
    apply: (p, d) => {
      p.betaHRGain *= mul(0.55, d)
      p.betaInoGain *= mul(0.58, d)
      p.alphaVascGain *= mul(0.58, d)
    },
  },
  {
    id: 'nebivolol',
    name: 'Nebivolol',
    category: 'sympatholytic',
    hook: 'β1-selective and a nitric-oxide-mediated vasodilator',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.betaHRGain *= mul(0.45, d)
      p.betaInoGain *= mul(0.52, d)
      p.arteriolarTone *= mul(0.86, d)
    },
  },
  {
    id: 'prazosin',
    name: 'Prazosin',
    category: 'sympatholytic',
    hook: 'α1 blocker — arteries and veins, hence first-dose syncope',
    doses: STANDARD,
    onsetMin: 45,
    apply: (p, d) => {
      p.alphaVascGain *= mul(0.32, d)
      p.venousTone *= mul(0.78, d)
    },
  },
  {
    id: 'doxazosin',
    name: 'Doxazosin',
    category: 'sympatholytic',
    hook: 'Long-acting α1 blocker',
    doses: STANDARD,
    onsetMin: 90,
    apply: (p, d) => {
      p.alphaVascGain *= mul(0.38, d)
      p.venousTone *= mul(0.82, d)
    },
  },
  {
    id: 'clonidine',
    name: 'Clonidine',
    category: 'sympatholytic',
    hook: 'Central α2 agonist — reduces sympathetic outflow at its source',
    doses: STANDARD,
    onsetMin: 45,
    apply: (p, d) => {
      p.centralSympathetic *= mul(0.55, d)
    },
  },
  {
    id: 'methyldopa',
    name: 'Methyldopa',
    category: 'sympatholytic',
    hook: 'Central α2 agonist via a false neurotransmitter — used in pregnancy',
    doses: STANDARD,
    onsetMin: 180,
    apply: (p, d) => {
      p.centralSympathetic *= mul(0.62, d)
    },
  },

  // ------------------------------------------------------------ calcium blockers
  {
    id: 'amlodipine',
    name: 'Amlodipine',
    category: 'calcium-blocker',
    hook: 'Dihydropyridine — vascular smooth muscle, not myocardium',
    doses: [
      { label: '2.5 mg', dose: 0.4 },
      { label: '5 mg', dose: 0.7 },
      { label: '10 mg', dose: 1 },
    ],
    onsetMin: 180,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.62, d)
    },
  },
  {
    id: 'nifedipine',
    name: 'Nifedipine',
    category: 'calcium-blocker',
    hook: 'Dihydropyridine; short-acting forms cause reflex tachycardia',
    doses: STANDARD,
    onsetMin: 25,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.58, d)
    },
  },
  {
    id: 'clevidipine',
    name: 'Clevidipine',
    category: 'calcium-blocker',
    hook: 'Ultra-short-acting IV dihydropyridine',
    doses: STANDARD,
    onsetMin: 3,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.6, d)
    },
  },
  {
    id: 'verapamil',
    name: 'Verapamil',
    category: 'calcium-blocker',
    hook: 'Non-dihydropyridine — most cardioselective, slows the AV node',
    doses: STANDARD,
    onsetMin: 20,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.84, d)
      p.blockCaChannel = Math.max(p.blockCaChannel, 0.62 * d)
      p.avConduction *= mul(0.45, d)
    },
  },
  {
    id: 'diltiazem',
    name: 'Diltiazem',
    category: 'calcium-blocker',
    hook: 'Non-dihydropyridine, intermediate between verapamil and the DHPs',
    doses: STANDARD,
    onsetMin: 20,
    apply: (p, d) => {
      p.arteriolarTone *= mul(0.78, d)
      p.blockCaChannel = Math.max(p.blockCaChannel, 0.48 * d)
      p.avConduction *= mul(0.55, d)
    },
  },

  // ------------------------------------------------------------------ inotropes
  {
    id: 'digoxin',
    name: 'Digoxin',
    category: 'inotrope',
    hook: 'Inhibits Na⁺/K⁺-ATPase → ↑intracellular Ca²⁺; plus a vagal effect',
    doses: STANDARD,
    onsetMin: 90,
    apply: (p, d) => {
      p.contractilityL *= mul(1.38, d)
      p.contractilityR *= mul(1.38, d)
      p.vagalTone *= mul(1.7, d)
      p.avConduction *= mul(0.5, d)
    },
  },
  {
    id: 'dobutamine',
    name: 'Dobutamine',
    category: 'inotrope',
    hook: 'β1 agonist — inotropy with mild β2 vasodilation',
    doses: STANDARD,
    onsetMin: 5,
    apply: (p, d) => {
      p.contractilityL *= mul(1.65, d)
      p.contractilityR *= mul(1.6, d)
      p.intrinsicHR *= mul(1.12, d)
      p.arteriolarTone *= mul(0.9, d)
    },
  },
  {
    id: 'milrinone',
    name: 'Milrinone',
    category: 'inotrope',
    hook: 'PDE3 inhibitor — an inodilator, and it bypasses β receptors',
    doses: STANDARD,
    onsetMin: 15,
    apply: (p, d) => {
      p.contractilityL *= mul(1.5, d)
      p.contractilityR *= mul(1.5, d)
      p.arteriolarTone *= mul(0.7, d)
      p.venousTone *= mul(0.8, d)
      p.pulmonaryTone *= mul(0.75, d)
    },
  },
  {
    id: 'dopamine',
    name: 'Dopamine',
    category: 'inotrope',
    hook: 'Receptor recruitment is dose-dependent: D1 → β1 → α1',
    doses: [
      { label: '2 µg/kg/min (D1)', dose: 0.25 },
      { label: '7 µg/kg/min (β1)', dose: 0.6 },
      { label: '15 µg/kg/min (α1)', dose: 1 },
    ],
    onsetMin: 5,
    apply: (p, d) => {
      // Low dose: D1-mediated renal vasodilation. The classical "renal dose"
      // teaching is included because it is examinable, but no trial has shown it
      // protects the kidney.
      p.afferentTone *= mul(0.85, Math.min(d / 0.25, 1))
      if (d > 0.25) {
        const beta = Math.min((d - 0.25) / 0.35, 1)
        p.contractilityL *= mul(1.45, beta)
        p.contractilityR *= mul(1.45, beta)
        p.intrinsicHR *= mul(1.2, beta)
      }
      if (d > 0.6) {
        const alpha = Math.min((d - 0.6) / 0.4, 1)
        p.arteriolarTone *= mul(1.45, alpha)
        p.venousTone *= mul(1.25, alpha)
        p.afferentTone *= mul(1.3, alpha)
      }
    },
  },
  {
    id: 'isoproterenol',
    name: 'Isoproterenol',
    category: 'inotrope',
    hook: 'Non-selective β agonist — β1 and β2, no α at all',
    doses: STANDARD,
    onsetMin: 3,
    apply: (p, d) => {
      p.contractilityL *= mul(1.55, d)
      p.contractilityR *= mul(1.55, d)
      p.intrinsicHR *= mul(1.45, d)
      p.arteriolarTone *= mul(0.68, d)
    },
  },

  // --------------------------------------------------------------- vasopressors
  {
    id: 'norepinephrine',
    name: 'Norepinephrine',
    category: 'vasopressor',
    hook: 'α1 ≫ β1 — first-line in septic shock',
    doses: STANDARD,
    onsetMin: 2,
    apply: (p, d) => {
      p.arteriolarTone *= mul(1.75, d)
      p.venousTone *= mul(1.3, d)
      p.contractilityL *= mul(1.18, d)
      p.contractilityR *= mul(1.18, d)
      p.afferentTone *= mul(1.25, d)
    },
  },
  {
    id: 'epinephrine',
    name: 'Epinephrine',
    category: 'vasopressor',
    hook: 'β at low dose, α dominates at high dose',
    doses: STANDARD,
    onsetMin: 2,
    apply: (p, d) => {
      p.contractilityL *= mul(1.6, d)
      p.contractilityR *= mul(1.6, d)
      p.intrinsicHR *= mul(1.35, d)
      p.arteriolarTone *= mul(1.3, d)
      p.venousTone *= mul(1.25, d)
    },
  },
  {
    id: 'phenylephrine',
    name: 'Phenylephrine',
    category: 'vasopressor',
    hook: 'Pure α1 agonist — watch the reflex bradycardia appear',
    doses: STANDARD,
    onsetMin: 2,
    apply: (p, d) => {
      p.arteriolarTone *= mul(1.6, d)
      p.venousTone *= mul(1.35, d)
      p.afferentTone *= mul(1.3, d)
    },
  },
  {
    id: 'vasopressin',
    name: 'Vasopressin',
    category: 'vasopressor',
    hook: 'V1 vasoconstriction plus V2 water retention',
    doses: STANDARD,
    onsetMin: 5,
    apply: (p, d) => {
      p.arteriolarTone *= mul(1.4, d)
      p.adhAutonomous += 4 * d
    },
  },

  // ------------------------------------------------------------- antiarrhythmics
  {
    id: 'quinidine',
    name: 'Quinidine',
    category: 'antiarrhythmic',
    hook: 'Class IA — blocks Na⁺ and K⁺ channels; α blockade too',
    doses: STANDARD,
    onsetMin: 30,
    apply: (p, d) => {
      p.blockNaChannel = Math.max(p.blockNaChannel, 0.45 * d)
      p.blockKChannel = Math.max(p.blockKChannel, 0.42 * d)
      p.alphaVascGain *= mul(0.78, d)
    },
  },
  {
    id: 'procainamide',
    name: 'Procainamide',
    category: 'antiarrhythmic',
    hook: 'Class IA — the drug-induced lupus one',
    doses: STANDARD,
    onsetMin: 20,
    apply: (p, d) => {
      p.blockNaChannel = Math.max(p.blockNaChannel, 0.45 * d)
      p.blockKChannel = Math.max(p.blockKChannel, 0.35 * d)
      p.contractilityL *= mul(0.88, d)
    },
  },
  {
    id: 'lidocaine',
    name: 'Lidocaine',
    category: 'antiarrhythmic',
    hook: 'Class IB — fast on/off, prefers ischaemic and depolarised tissue',
    doses: STANDARD,
    onsetMin: 3,
    apply: (p, d) => {
      // Barely touches normal myocardium: the whole point of IB kinetics
      p.blockNaChannel = Math.max(p.blockNaChannel, 0.14 * d)
    },
  },
  {
    id: 'mexiletine',
    name: 'Mexiletine',
    category: 'antiarrhythmic',
    hook: 'Oral class IB',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.blockNaChannel = Math.max(p.blockNaChannel, 0.15 * d)
    },
  },
  {
    id: 'flecainide',
    name: 'Flecainide',
    category: 'antiarrhythmic',
    hook: 'Class IC — strongest Na⁺ block, dissociates slowly',
    doses: STANDARD,
    onsetMin: 45,
    apply: (p, d) => {
      p.blockNaChannel = Math.max(p.blockNaChannel, 0.82 * d)
      p.contractilityL *= mul(0.86, d)
    },
  },
  {
    id: 'propafenone',
    name: 'Propafenone',
    category: 'antiarrhythmic',
    hook: 'Class IC with some β blockade',
    doses: STANDARD,
    onsetMin: 45,
    apply: (p, d) => {
      p.blockNaChannel = Math.max(p.blockNaChannel, 0.72 * d)
      p.betaHRGain *= mul(0.82, d)
    },
  },
  {
    id: 'amiodarone',
    name: 'Amiodarone',
    category: 'antiarrhythmic',
    hook: 'All four Vaughan-Williams classes at once',
    doses: STANDARD,
    onsetMin: 120,
    apply: (p, d) => {
      p.blockKChannel = Math.max(p.blockKChannel, 0.6 * d)
      p.blockNaChannel = Math.max(p.blockNaChannel, 0.25 * d)
      p.blockCaChannel = Math.max(p.blockCaChannel, 0.2 * d)
      p.betaHRGain *= mul(0.75, d)
      p.arteriolarTone *= mul(0.9, d)
    },
  },
  {
    id: 'sotalol',
    name: 'Sotalol',
    category: 'antiarrhythmic',
    hook: 'Class III with non-selective β blockade',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      p.blockKChannel = Math.max(p.blockKChannel, 0.58 * d)
      p.betaHRGain *= mul(0.55, d)
      p.betaInoGain *= mul(0.6, d)
    },
  },
  {
    id: 'dofetilide',
    name: 'Dofetilide',
    category: 'antiarrhythmic',
    hook: 'Pure IKr blocker — QT prolongation with nothing to offset it',
    doses: STANDARD,
    onsetMin: 30,
    apply: (p, d) => {
      p.blockKChannel = Math.max(p.blockKChannel, 0.62 * d)
    },
  },
  {
    id: 'ibutilide',
    name: 'Ibutilide',
    category: 'antiarrhythmic',
    hook: 'IV class III for acute conversion of atrial fibrillation or flutter',
    doses: STANDARD,
    onsetMin: 10,
    apply: (p, d) => {
      p.blockKChannel = Math.max(p.blockKChannel, 0.6 * d)
    },
  },
  {
    id: 'adenosine',
    name: 'Adenosine',
    category: 'antiarrhythmic',
    hook: 'A1 receptor → K⁺ efflux, transient complete AV block',
    doses: [{ label: '6 mg', dose: 0.7 }, { label: '12 mg', dose: 1 }],
    onsetMin: 0.2,
    apply: (p, d) => {
      p.avConduction *= mul(0.08, d)
      p.vagalTone *= mul(2.2, d)
      p.arteriolarTone *= mul(0.82, d)
    },
  },
  {
    id: 'atropine',
    name: 'Atropine',
    category: 'antiarrhythmic',
    hook: 'Muscarinic antagonist — removes vagal brake on the SA and AV nodes',
    doses: STANDARD,
    onsetMin: 2,
    apply: (p, d) => {
      p.vagalTone *= mul(0.25, d)
      p.avConduction *= mul(1.4, d)
    },
  },
  // ------------------------------------------------------------------- other
  {
    id: 'nsaid',
    name: 'NSAID (indomethacin)',
    category: 'other',
    hook: 'Blocks cyclo-oxygenase — removes the prostaglandins that dilate the afferent arteriole',
    doses: STANDARD,
    onsetMin: 60,
    apply: (p, d) => {
      // Vasodilator prostaglandins matter most when the afferent arteriole is
      // already being squeezed. Combine this with an ACE inhibitor (efferent
      // dilation) and a diuretic (volume depletion) and you have the "triple
      // whammy" that puts filtration pressure in a vice from both ends.
      p.afferentTone *= mul(1.55, d)
      p.arteriolarTone *= mul(1.08, d)
      // Loss of prostaglandin-mediated inhibition of distal sodium reabsorption
      p.naIntake += 25 * d
    },
  },
  {
    id: 'desmopressin',
    name: 'Desmopressin (DDAVP)',
    category: 'other',
    hook: 'Selective V2 agonist — replaces ADH without the V1 vasoconstriction',
    doses: STANDARD,
    onsetMin: 45,
    apply: (p, d) => {
      p.adhAutonomous += 3.5 * d
    },
  },
  {
    id: 'insulin-dextrose',
    name: 'Insulin + dextrose',
    category: 'other',
    hook: 'Drives K⁺ into cells via Na⁺/K⁺-ATPase — shifts, does not remove',
    doses: [
      { label: '5 units', dose: 0.5 },
      { label: '10 units', dose: 1 },
    ],
    onsetMin: 15,
    apply: (p, d) => {
      // A shift, not a removal: total body potassium is unchanged, so the level
      // rebounds in a few hours unless something actually excretes it.
      p.kShiftIn += 42 * d
    },
  },
  {
    id: 'salbutamol',
    name: 'Salbutamol (nebulised)',
    category: 'other',
    hook: 'β2 agonist — a second transcellular K⁺ shift, additive with insulin',
    doses: STANDARD,
    onsetMin: 20,
    apply: (p, d) => {
      p.kShiftIn += 24 * d
      p.intrinsicHR *= mul(1.12, d)
      p.arteriolarTone *= mul(0.93, d)
    },
  },
  {
    id: 'ivabradine',
    name: 'Ivabradine',
    category: 'antiarrhythmic',
    hook: 'Blocks the funny current in the SA node — rate only, no inotropy',
    doses: STANDARD,
    onsetMin: 45,
    apply: (p, d) => {
      p.blockFunny = Math.max(p.blockFunny, 0.38 * d)
    },
  },
]

export const PRESCRIBABLE_BY_ID = new Map(PRESCRIBABLE.map((d) => [d.id, d]))

export const CATEGORY_LABEL: Record<DrugCategory, string> = {
  diuretic: 'Diuretics',
  raas: 'RAAS agents',
  vasodilator: 'Vasodilators',
  sympatholytic: 'Sympatholytics',
  'calcium-blocker': 'Calcium channel blockers',
  inotrope: 'Inotropes',
  vasopressor: 'Vasopressors',
  antiarrhythmic: 'Antiarrhythmics',
  other: 'Other',
}

export interface ActivePrescription {
  id: string
  dose: number
  doseLabel: string
  /** Simulated minute the drug was started, for onset ramping. */
  startedAt: number
}

/**
 * Fold every active prescription into a parameter set. Effects ramp in over
 * each drug's onset time so that a fast IV push and a slow oral dose do not
 * look identical on the trend charts.
 */
export function applyPrescriptions(
  base: Params,
  active: ActivePrescription[],
  now: number,
): Params {
  const p: Params = { ...base }
  for (const rx of active) {
    const spec = PRESCRIBABLE_BY_ID.get(rx.id)
    if (!spec) continue
    const elapsed = Math.max(now - rx.startedAt, 0)
    const ramp = spec.onsetMin <= 0 ? 1 : 1 - Math.exp((-3 * elapsed) / spec.onsetMin)
    spec.apply(p, rx.dose * ramp)
  }
  return p
}
