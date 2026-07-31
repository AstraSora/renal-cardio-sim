import type { Params, SimState } from './types'

/**
 * Structural constants for the four-compartment closed-loop circulation plus the
 * glomerular / tubular renal model.
 *
 * Sources for the physiologic anchors:
 *  - Guyton & Hall, Textbook of Medical Physiology (venous return / mean systemic
 *    filling pressure formulation, pressure natriuresis).
 *  - Costanzo, Physiology (normal values, glomerular Starling forces).
 *  - Boron & Boulpaep (Kf ≈ 12.5 mL/min/mmHg; π rising along the glomerular capillary).
 *
 * Values marked MODELLING CHOICE are tuned so the assembled model reproduces the
 * standard normal resting operating point; they are not independently measured.
 */

// ---------------------------------------------------------------------------
// Circulation
// ---------------------------------------------------------------------------

/** Body surface area of an average adult, m² — used for cardiac index. */
export const BODY_SURFACE_AREA = 1.9

/** Systemic arterial compliance, L/mmHg. Measured ~1.5–2 mL/mmHg. */
export const C_ART = 0.0018
/** Systemic arterial unstressed volume, L. MODELLING CHOICE. */
export const V0_ART = 0.55

/** Systemic venous compliance, L/mmHg (~20–24x arterial; venous system holds ~65% of blood). */
export const C_VEN = 0.1
/** Systemic venous unstressed volume at normal venous tone, L. MODELLING CHOICE. */
export const V0_VEN = 3.44

/** Pulmonary arterial compliance, L/mmHg. */
export const C_PA = 0.004
export const V0_PA = 0.1

/** Pulmonary venous + left atrial compliance, L/mmHg. */
export const C_PV = 0.022
export const V0_PV = 0.3

/** Normal systemic vascular resistance, mmHg/(L/min) — (MAP−CVP)/CO = (93−4)/5.0 ≈ 17.8. */
export const R_SYS_0 = 17.8
/** Normal pulmonary vascular resistance — (PAmean−PCWP)/CO = (14−8)/5.0 ≈ 1.2. */
export const R_PULM_0 = 1.2

/** Frank–Starling preload half-saturation constants (mmHg). MODELLING CHOICE. */
export const K_PRELOAD_L = 6.0
export const K_PRELOAD_R = 3.5

/** Peak stroke volume scaling (L) so that normal preload ⇒ SV ≈ 70 mL. */
export const SV_MAX_L = 0.1247
export const SV_MAX_R = 0.152

/** LV end-systolic volume at normal contractility (L) — EF ≈ 0.62 with EDV 0.115 L. */
export const ESV_0 = 0.044

// ---------------------------------------------------------------------------
// Renal
// ---------------------------------------------------------------------------

/**
 * Autoregulatory targets. Between roughly 80 and 180 mmHg the afferent
 * arteriole sets its own resistance so that BOTH renal blood flow and
 * glomerular capillary pressure are defended: R_aff = (P_perfusion − Pgc)/RBF.
 * At the normal operating point this reproduces R_AFF_0 exactly.
 */
export const PGC_TARGET = 48
export const RBF_TARGET = 1.1
export const AUTOREG_LOW = 80
export const AUTOREG_HIGH = 180

/** Afferent arteriolar resistance, mmHg/(L/min). Anchors Pgc ≈ 48 at MAP 93, RBF 1.1. */
export const R_AFF_0 = (93 - PGC_TARGET) / RBF_TARGET
/** Efferent arteriolar resistance, mmHg/(L/min). */
export const R_EFF_0 = 28.4
/** Post-glomerular (peritubular + renal venous) resistance, mmHg/(L/min). */
export const R_RENAL_VEN = 12.7

/** Glomerular ultrafiltration coefficient, L/min/mmHg (= 12.5 mL/min/mmHg). */
export const KF_0 = 0.0125
/** Bowman's space hydrostatic pressure, mmHg. */
export const P_BOWMAN = 10
/** Afferent (systemic) plasma oncotic pressure, mmHg. */
export const PI_ARTERIAL = 25
/** Haematocrit — sets RPF = RBF × (1 − Hct). */
export const HEMATOCRIT = 0.45

/** Fraction of filtered Na reabsorbed by each nephron segment (standard Step-1 values). */
export const SEGMENT_REABSORPTION = {
  pct: 0.67, // proximal convoluted tubule
  tal: 0.25, // thick ascending limb
  dct: 0.05, // distal convoluted tubule
  cd: 0.024, // collecting duct (principal cells, ENaC) — aldosterone-sensitive
} as const
// Sum ≈ 0.994 ⇒ baseline FE_Na ≈ 0.6%, the standard normal value on a 150 mEq/day diet.

/**
 * The same numbers expressed as "fraction of the load *delivered* to that
 * segment", which is how the tubular cascade is actually computed. Derived from
 * SEGMENT_REABSORPTION so the two can never drift apart.
 */
export const DELIVERED_FRACTION = {
  pct: SEGMENT_REABSORPTION.pct,
  tal: SEGMENT_REABSORPTION.tal / (1 - SEGMENT_REABSORPTION.pct),
  dct:
    SEGMENT_REABSORPTION.dct /
    (1 - SEGMENT_REABSORPTION.pct - SEGMENT_REABSORPTION.tal),
  cd:
    SEGMENT_REABSORPTION.cd /
    (1 -
      SEGMENT_REABSORPTION.pct -
      SEGMENT_REABSORPTION.tal -
      SEGMENT_REABSORPTION.dct),
} as const

/** Plasma volume as a fraction of ECF volume (≈ 2.8 L of 14 L). */
export const PLASMA_FRACTION_OF_ECF = 0.2

// ---------------------------------------------------------------------------
// Neurohumoral time constants (minutes)
// ---------------------------------------------------------------------------
export const TAU = {
  /** Baroreflex — seconds. */
  baro: 0.08,
  /** Baroreflex set-point resetting — the reason chronic hypertension is not corrected. */
  baroReset: 60 * 48,
  /** Renin release / clearance. */
  renin: 15,
  /** Angiotensin II — plasma half-life is <1 min. */
  angII: 0.5,
  /** Aldosterone — genomic effects take hours. */
  aldo: 90,
  /** ADH. */
  adh: 12,
  /** ANP/BNP. */
  anp: 20,
} as const

// ---------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------

export function defaultParams(): Params {
  return {
    intrinsicHR: 72,
    contractilityL: 1,
    contractilityR: 1,
    diastolicStiffness: 1,
    betaHRGain: 1,
    betaInoGain: 1,
    avConduction: 1,

    arteriolarTone: 1,
    venousTone: 1,
    pulmonaryTone: 1,
    alphaVascGain: 1,

    afferentTone: 1,
    efferentTone: 1,
    kfMultiplier: 1,
    tgfGain: 1,
    nephronMass: 1,
    renalArteryStenosis: 0,
    plasmaOncotic: 1,
    glomerularBarrier: 1,

    blockPCT: 0,
    blockTAL: 0,
    blockDCT: 0,
    blockENaC: 0,
    blockMR: 0,
    blockV2: 0,
    adhSecretion: 1,
    adhAutonomous: 0,
    osmoticLoad: 0,

    aceActivity: 1,
    at1Availability: 1,
    reninRelease: 1,
    aldoSynthesis: 1,
    neprilysinActivity: 1,
    baroGain: 1,
    centralSympathetic: 1,

    naIntake: 150,
    waterIntake: 2.0,
    kIntake: 70,

    kShiftIn: 0,
    bicarbDrift: 0,
    unmeasuredAnions: 0,
    respiratoryDrive: 1,
    arterialStiffness: 1,

    blockNaChannel: 0,
    blockKChannel: 0,
    blockCaChannel: 0,
    blockFunny: 0,
    vagalTone: 1,
  }
}

/** Healthy 70 kg adult at rest — the model's steady state. */
export function defaultState(): SimState {
  return {
    t: 0,

    vArt: V0_ART + C_ART * 93,
    vVen: V0_VEN + C_VEN * 4.2,
    vPulmArt: V0_PA + C_PA * 14,
    vPulmVen: V0_PV + C_PV * 8,

    naBody: 140 * 14,
    ecfWater: 14,
    kBody: 4.2 * 14 * 3,
    kShifted: 0,
    hco3: 24,

    renin: 1,
    angII: 1,
    aldo: 1,
    adh: 1,
    anp: 1,
    sympathetic: 1,
    baroSetpoint: 93,

    map: 93,
    systolic: 120,
    diastolic: 80,
    pulsePressure: 40,
    hr: 72,
    svLeft: 0.07,
    svRight: 0.07,
    co: 5.0,
    ci: 2.6,
    ef: 0.62,
    edv: 0.115,
    esv: 0.045,
    cvp: 4.2,
    pcwp: 8,
    paMean: 14,
    svr: R_SYS_0,
    pvr: R_PULM_0,
    bloodVolume: 5.0,

    rbf: 1.1,
    rpf: 0.605,
    gfr: 0.125,
    ff: 0.207,
    pgc: 48,
    filteredNa: 17.5,
    feNa: 0.6,
    unaV: 150,
    urineOutput: 1.5,
    urineOsm: 600,
    freeWaterClearance: -0.5,
    serumNa: 140,
    serumK: 4.2,
    serumOsm: 290,
    creatinine: 1.0,
    bun: 14,
    bunCrRatio: 14,

    mvo2: 1,
    lungWater: 1,
    peripheralEdema: 0,
    bnp: 30,
    ph: 7.4,
    pco2: 40,
    anionGap: 10,

    prInterval: 160,
    qrsDuration: 90,
    qtInterval: 400,
    qtc: 420,
  }
}
