# Cardiorenal Sim

An interactive cardiorenal physiology and pharmacology simulator for USMLE Step 1.

**Live:** https://renal-cardio-sim.web.app

The point is systems thinking. Rather than presenting the arrows to memorise, it
runs a quantitative model of the heart, the circulation and the kidney and lets
the arrows emerge. Give a loop diuretic and potassium falls because sodium
delivery to the collecting duct rose — not because a table said so.

## What's inside

| Mode | What it does |
|---|---|
| **Simulator** | 14 patients. A monitor with reference ranges and deltas, a live pressure–volume loop, the Guyton cardiac-output/venous-return diagram, the nephron sodium cascade, and the neurohumoral panel. 72 agents can be prescribed and titrated. |
| **Cases** | Predict-then-reveal. Commit to a direction for each variable, then the engine actually performs the intervention — its output is the mark scheme. |
| **Loops** | The nine feedback circuits as causal diagrams, with live values on every node. |
| **Pharmacology** | 109 agents by mechanism: molecular target, site of action, adverse effects, discriminating facts. |
| **Reference** | Physiology concepts with equations and arrow tables, 35 conditions, normal values, tubular disorders. |

## The engine

`src/engine/` is a lumped-parameter model, not a lookup table.

- **Circulation** — four compartments (systemic arterial and venous, pulmonary
  arterial and venous) in a closed loop, solved at the Guyton cardiac-output /
  venous-return intersection. Left and right hearts are separate, which is why
  left-sided failure backs up into the lungs and right-sided failure backs up
  into the systemic veins.
- **Kidney** — glomerular Starling forces with independently controllable
  afferent and efferent arterioles, myogenic autoregulation that defends both
  renal blood flow and glomerular capillary pressure, tubuloglomerular feedback,
  and a segment-by-segment tubular model (PCT, TAL, DCT, collecting duct).
- **Control loops** — arterial baroreflex with set-point resetting, RAAS with
  realistic time constants (renin minutes, aldosterone hours), ADH with separate
  osmotic and baroreceptor drives, natriuretic peptides, and pressure natriuresis.

Drugs act **only** on receptors, transporters and channels. Nothing sets a blood
pressure or a potassium directly — those are worked out from the mechanism, so
the simulator can explain itself and can surprise you.

At rest the model reproduces a textbook adult: 118/79, CO 5.0 L/min, EF 63%,
CVP 3, PCWP 8, GFR 125 mL/min, FF 20.6%, FE_Na 0.59%, creatinine 1.0, pH 7.40,
with every hormone at 1.0 and sodium excretion exactly matching intake.

### Tests are physiology, not code

`src/engine/validation.test.ts` asserts textbook behaviour — haemorrhage,
saline loading, pressure natriuresis, each diuretic class, ACE inhibition
(including in renal artery stenosis), HFrEF and HFpEF, isolated right
ventricular failure, CKD, SIADH, central and nephrogenic diabetes insipidus,
the electrolyte ECG effects, the antiarrhythmic classes, and renal
autoregulation. If a change breaks one, the engine has become a worse teacher
whatever the code says.

```bash
npm test
```

## Content provenance

`/research` holds the source datasets, compiled against First Aid, Costanzo,
Boron & Boulpaep and Katzung, then audited by an independent adversarial
fact-checking pass per domain. That pass caught real errors, including a
critical one — acetazolamide listed as a urinary alkaliniser for salicylate
overdose, where it is actively harmful. `npm run build:data` normalises those
files into the payloads the app fetches.

## Development

```bash
npm install
npm run dev            # dev server
npm test               # physiology validation suite
npm run build          # regenerate baseline + data, typecheck, bundle
firebase deploy --only hosting
```

`src/engine/baseline.json` is a build artefact: the equilibrated healthy adult,
precomputed because settling it takes seconds. `baseline.test.ts` asserts it
still matches a fresh equilibration so it cannot silently go stale.

## A caveat worth repeating

This is a study tool, not a clinical tool. The model is built so that the
*direction* and the *mechanism* are right, not to predict any individual
patient. Magnitudes are approximate and some are deliberately simplified.
Always check against your primary sources.
