/**
 * Core type definitions for the cardiorenal simulation engine.
 *
 * Design principle: every quantity carries real units and a defensible normal
 * value. Where a constant is a modelling choice rather than a measured value it
 * is labelled as such in `constants.ts`.
 */

/** Levers a drug / disease can pull. These are *parameters*, not state. */
export interface Params {
  // ---- Cardiac ----
  /** Intrinsic sinus rate before autonomic modulation (bpm). */
  intrinsicHR: number
  /** LV contractility multiplier (1 = normal). */
  contractilityL: number
  /** RV contractility multiplier (1 = normal). */
  contractilityR: number
  /** LV diastolic stiffness multiplier (>1 = stiff ventricle, HFpEF). */
  diastolicStiffness: number
  /** Multiplier on the sympathetic → heart-rate gain (β1 blockade lowers this). */
  betaHRGain: number
  /** Multiplier on the sympathetic → contractility gain (β1 blockade lowers this). */
  betaInoGain: number
  /** Direct AV-nodal conduction multiplier (1 = normal, <1 = slowed). */
  avConduction: number

  // ---- Vasculature ----
  /** Systemic arteriolar resistance multiplier (1 = normal). Afterload lever. */
  arteriolarTone: number
  /** Venoconstriction multiplier — <1 means venodilation (↑unstressed volume). */
  venousTone: number
  /** Pulmonary vascular resistance multiplier. */
  pulmonaryTone: number
  /** Multiplier on sympathetic → α1 vasoconstriction gain (α-blockers lower this). */
  alphaVascGain: number

  // ---- Renal haemodynamics ----
  /** Afferent arteriolar resistance multiplier. */
  afferentTone: number
  /** Efferent arteriolar resistance multiplier. */
  efferentTone: number
  /** Glomerular ultrafiltration coefficient multiplier (Kf). */
  kfMultiplier: number
  /** Strength of tubuloglomerular feedback (0 = abolished, as with loop diuretics). */
  tgfGain: number
  /** Fraction of nephrons still functioning (CKD). */
  nephronMass: number
  /** Fractional narrowing of the renal artery, 0–0.9 (renovascular hypertension). */
  renalArteryStenosis: number
  /** Plasma oncotic pressure multiplier (<1 = hypoalbuminaemia / nephrotic syndrome). */
  plasmaOncotic: number
  /** Glomerular barrier integrity, 1 = intact, <1 = proteinuria. */
  glomerularBarrier: number

  // ---- Tubular transport (fractional block of that segment's Na reabsorption) ----
  /** Proximal tubule Na reabsorption block, 0–1 (acetazolamide, SGLT2i, osmotic). */
  blockPCT: number
  /** Thick ascending limb block, 0–1 (loop diuretics). */
  blockTAL: number
  /** Distal convoluted tubule block, 0–1 (thiazides). */
  blockDCT: number
  /** Collecting duct ENaC block, 0–1 (amiloride, triamterene). */
  blockENaC: number
  /** Mineralocorticoid receptor block, 0–1 (spironolactone, eplerenone). */
  blockMR: number
  /** V2 receptor block, 0–1 (tolvaptan, conivaptan, demeclocycline). */
  blockV2: number
  /** ADH secretion multiplier — 0 = complete central DI. Scales the regulated drive. */
  adhSecretion: number
  /**
   * Autonomous, unregulated ADH release that does not respond to plasma
   * osmolality. This — not a bigger multiplier — is what SIADH actually is.
   */
  adhAutonomous: number
  /** Osmotic diuresis load (mOsm/min of non-reabsorbable solute; mannitol, glucose). */
  osmoticLoad: number

  // ---- Neurohumoral pharmacology ----
  /** ACE activity multiplier (ACE inhibitors lower this). */
  aceActivity: number
  /** AT1 receptor availability (ARBs lower this). */
  at1Availability: number
  /** Renin release multiplier — direct renin inhibitors and β-blockers lower this. */
  reninRelease: number
  /** Aldosterone synthesis multiplier (independent of ATII; e.g. adrenal adenoma ↑). */
  aldoSynthesis: number
  /** Natriuretic peptide degradation multiplier (neprilysin inhibition lowers this). */
  neprilysinActivity: number
  /** Baroreflex gain multiplier (0 = denervated). */
  baroGain: number
  /** Central sympathetic outflow multiplier (clonidine / methyldopa lower this). */
  centralSympathetic: number

  // ---- Body fluid / intake ----
  /** Dietary Na intake, mEq/day. */
  naIntake: number
  /** Water intake, L/day (thirst adds to this). */
  waterIntake: number
  /** K intake, mEq/day. */
  kIntake: number

  // ---- Electrolyte / acid-base modifiers ----
  /** Transcellular K shift into cells (negative = shift out, e.g. acidosis, digoxin OD). */
  kShiftIn: number
  /** Extra HCO3 generation/loss (mEq/day; CA inhibition is negative). */
  bicarbDrift: number
  /** Unmeasured anions added to the anion gap (mEq/L). */
  unmeasuredAnions: number
  /** Ventilatory drive multiplier — <1 hypoventilation, >1 hyperventilation. */
  respiratoryDrive: number
  /** Arterial (aortic) stiffness multiplier — >1 lowers compliance, widens pulse pressure. */
  arterialStiffness: number

  // ---- Electrophysiology (for the ECG/AP panel) ----
  /** Phase-0 Na current block, 0–1 (Class I antiarrhythmics). */
  blockNaChannel: number
  /** Phase-3 K current block, 0–1 (Class III). */
  blockKChannel: number
  /** L-type Ca current block, 0–1 (non-DHP CCBs). */
  blockCaChannel: number
  /** Funny current (I_f) block, 0–1 (ivabradine). */
  blockFunny: number
  /** Vagal tone on the AV node (digoxin, adenosine, carotid massage). */
  vagalTone: number
}

/** Integrated + derived state of the whole organism. */
export interface SimState {
  /** Simulated time, minutes since scenario start. */
  t: number

  // ---- Integrated compartment volumes (L) ----
  vArt: number
  vVen: number
  vPulmArt: number
  vPulmVen: number

  // ---- Integrated body fluid ----
  /** ECF Na content, mEq. */
  naBody: number
  /** ECF water volume, L. */
  ecfWater: number
  /** Total body K, mEq (ECF-relevant pool). */
  kBody: number
  /**
   * Potassium currently displaced into cells, mEq. Insulin, β2 agonists and
   * alkalosis move potassium across the cell membrane without removing any from
   * the body, so this is held separately from `kBody` — and decays back when the
   * drive stops, which is exactly why a shift alone is not a treatment.
   */
  kShifted: number
  /** Serum bicarbonate, mEq/L. */
  hco3: number

  // ---- Integrated neurohumoral (all normalised, 1 = normal resting) ----
  renin: number
  angII: number
  aldo: number
  adh: number
  anp: number
  sympathetic: number
  /** Slowly-resetting baroreflex set point (mmHg). */
  baroSetpoint: number

  // ---- Derived haemodynamics (computed each step) ----
  map: number
  systolic: number
  diastolic: number
  pulsePressure: number
  hr: number
  svLeft: number
  svRight: number
  co: number
  /** Cardiac index, L/min/m². */
  ci: number
  ef: number
  edv: number
  esv: number
  /** Right atrial / central venous pressure (mmHg). */
  cvp: number
  /** Pulmonary capillary wedge ≈ left atrial pressure (mmHg). */
  pcwp: number
  paMean: number
  svr: number
  pvr: number
  bloodVolume: number

  // ---- Derived renal ----
  rbf: number
  rpf: number
  gfr: number
  ff: number
  /** Glomerular capillary hydrostatic pressure (mmHg). */
  pgc: number
  filteredNa: number
  /** Fractional excretion of sodium (%). */
  feNa: number
  /** Urinary Na excretion, mEq/day. */
  unaV: number
  /** Urine output, L/day. */
  urineOutput: number
  /** Urine osmolality, mOsm/kg. */
  urineOsm: number
  /** Free water clearance, L/day. */
  freeWaterClearance: number
  serumNa: number
  serumK: number
  serumOsm: number
  creatinine: number
  bun: number
  /** Estimated GFR-derived stage marker for the UI. */
  bunCrRatio: number

  // ---- Derived misc ----
  /** Myocardial O2 demand index (1 = normal). */
  mvo2: number
  /** Lung water index; >1 = interstitial oedema, >1.6 = frank pulmonary oedema. */
  lungWater: number
  /** Peripheral oedema index driven by CVP. */
  peripheralEdema: number
  /** BNP, pg/mL. */
  bnp: number
  /** Arterial pH (from HCO3 and a fixed-ish pCO2 with respiratory compensation). */
  ph: number
  pco2: number
  anionGap: number

  // ---- ECG intervals (ms) ----
  prInterval: number
  qrsDuration: number
  qtInterval: number
  qtc: number
}

export interface Perturbation {
  id: string
  label: string
  /** Applied as parameter multipliers/offsets. */
  apply: (p: Params, state: SimState) => void
}

