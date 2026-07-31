import { useState } from 'react'
import { CHALLENGES, type Challenge, type Direction } from '../data/challenges'
import { SCENARIO_BY_ID } from '../data/scenarios'
import { defaultParams } from '../engine/constants'
import { equilibrate, healthyBaseline, step } from '../engine/model'
import type { SimState } from '../engine/types'
import { Panel } from '../ui/primitives'
import { METRIC_BY_KEY } from '../ui/ranges'

/** Extra metrics that are not in the shared reference table. */
const EXTRA: Record<string, { label: string; unit: string; dp: number; get: (s: SimState) => number }> = {
  renin: { label: 'Renin activity', unit: '× normal', dp: 2, get: (s) => s.renin },
}

const readMetric = (key: string, s: SimState) => {
  const m = METRIC_BY_KEY.get(key)
  if (m) return { label: m.label, unit: m.unit, dp: m.dp, value: m.get(s) }
  const e = EXTRA[key]
  return { label: e.label, unit: e.unit, dp: e.dp, value: e.get(s) }
}

/**
 * What counts as a real move is scaled to the width of that measure's own
 * reference range, not to a flat percentage. A 3 mEq/L fall in sodium is only
 * 2% but is clinically enormous; a 3 mmHg change in MAP is neither.
 */
function actualDirection(key: string, before: number, after: number): Direction {
  const m = METRIC_BY_KEY.get(key)
  const threshold = m ? 0.12 * (m.high - m.low) : Math.abs(before) * 0.05
  if (Math.abs(after - before) < threshold) return 'same'
  return after > before ? 'up' : 'down'
}

interface Result {
  before: SimState
  after: SimState
}

export default function Cases() {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, Direction>>({})
  const [result, setResult] = useState<Result | null>(null)
  const [score, setScore] = useState({ correct: 0, total: 0 })
  const [busy, setBusy] = useState(false)

  const challenge = CHALLENGES[index]

  const reveal = () => {
    setBusy(true)
    // Deliberately synchronous: the engine settles a scenario in well under a
    // second, and a spinner that never appears is better than a fake delay.
    requestAnimationFrame(() => {
      const res = runChallenge(challenge)
      setResult(res)
      const got = challenge.predict.filter((k) => {
        const before = readMetric(k, res.before).value
        const after = readMetric(k, res.after).value
        return answers[k] === actualDirection(k, before, after)
      }).length
      setScore((s) => ({
        correct: s.correct + got,
        total: s.total + challenge.predict.length,
      }))
      setBusy(false)
    })
  }

  const next = () => {
    setIndex((i) => (i + 1) % CHALLENGES.length)
    setAnswers({})
    setResult(null)
  }

  const goTo = (i: number) => {
    setIndex(i)
    setAnswers({})
    setResult(null)
  }

  const allAnswered = challenge.predict.every((k) => answers[k])

  return (
    <div className="flex flex-col gap-3">
      <Panel bodyClass="flex flex-wrap items-center gap-3 p-3">
        <h1 className="text-lg font-semibold tracking-tight text-slate-50">
          Predict the arrows
        </h1>
        <p className="min-w-[220px] flex-1 text-[0.82rem] text-slate-400">
          Commit to a direction before you look. The model then actually performs
          the intervention on the patient — its output is the answer key.
        </p>
        {score.total > 0 && (
          <div className="tnum rounded-lg border border-ink-600 bg-ink-850/70 px-3 py-1.5 text-center">
            <div className="text-[0.62rem] uppercase tracking-wider text-slate-500">Score</div>
            <div className="text-lg font-semibold text-slate-100">
              {score.correct}
              <span className="text-slate-600">/{score.total}</span>
            </div>
          </div>
        )}
      </Panel>

      <div className="flex flex-wrap gap-1.5">
        {CHALLENGES.map((c, i) => (
          <button
            key={c.id}
            onClick={() => goTo(i)}
            className={`btn px-2 py-1 text-[0.7rem] ${i === index ? 'btn-primary' : ''}`}
            title={c.title}
          >
            {i + 1}
            <span className="ml-1 text-[0.6rem] opacity-70">{'★'.repeat(c.difficulty)}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel bodyClass="p-4">
          <div className="mb-1 flex items-baseline gap-2">
            <h2 className="text-lg font-semibold text-slate-100">{challenge.title}</h2>
            <span className="ml-auto text-[0.68rem] text-amber-500">
              {'★'.repeat(challenge.difficulty)}
            </span>
          </div>
          <p className="mb-3 text-[0.88rem] leading-relaxed text-slate-400">{challenge.stem}</p>

          <div className="mb-4 rounded-lg border border-sky-900/50 bg-sky-950/25 p-3">
            <div className="panel-title mb-1 text-sky-400/80">Intervention</div>
            <p className="text-[0.9rem] text-sky-50">{challenge.intervention}</p>
            <p className="mt-1 text-[0.72rem] text-sky-300/60">
              Read the result after{' '}
              {challenge.runMinutes >= 1440
                ? `${Math.round(challenge.runMinutes / 1440)} day(s)`
                : `${Math.round(challenge.runMinutes / 60)} hour(s)`}
              .
            </p>
          </div>

          <div className="panel-title mb-2">Which way does each move?</div>
          <ul className="flex flex-col gap-1.5">
            {challenge.predict.map((key) => {
              const meta = METRIC_BY_KEY.get(key) ?? EXTRA[key]
              const before = result ? readMetric(key, result.before) : null
              const after = result ? readMetric(key, result.after) : null
              const truth = before && after ? actualDirection(key, before.value, after.value) : null
              const picked = answers[key]
              const right = truth !== null && picked === truth
              return (
                <li
                  key={key}
                  className={`flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-2 ${
                    truth === null
                      ? 'border-ink-600/60 bg-ink-850/40'
                      : right
                        ? 'border-emerald-800/60 bg-emerald-950/25'
                        : 'border-rose-900/60 bg-rose-950/25'
                  }`}
                >
                  <span className="min-w-[7.5rem] text-[0.84rem] font-medium text-slate-200">
                    {'label' in meta ? meta.label : key}
                  </span>

                  <div className="flex gap-1" role="group" aria-label={`Prediction for ${key}`}>
                    {(['up', 'same', 'down'] as Direction[]).map((d) => (
                      <button
                        key={d}
                        disabled={result !== null}
                        onClick={() => setAnswers((a) => ({ ...a, [key]: d }))}
                        aria-pressed={picked === d}
                        className={`btn w-10 px-0 py-1 text-[0.85rem] ${
                          picked === d ? 'btn-primary' : ''
                        }`}
                      >
                        {d === 'up' ? '↑' : d === 'down' ? '↓' : '='}
                      </button>
                    ))}
                  </div>

                  {truth !== null && before && after && (
                    <div className="ml-auto flex items-center gap-2 text-[0.78rem]">
                      <span className="tnum text-slate-500">
                        {before.value.toFixed(before.dp)} → {after.value.toFixed(after.dp)}{' '}
                        <span className="text-slate-600">{after.unit}</span>
                      </span>
                      <span
                        className={`text-base font-bold ${
                          right ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {truth === 'up' ? '↑' : truth === 'down' ? '↓' : '='}
                      </span>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>

          <div className="mt-4 flex flex-wrap gap-2">
            {result === null ? (
              <button
                className="btn btn-primary px-4 py-2"
                disabled={!allAnswered || busy}
                onClick={reveal}
              >
                {busy ? 'Running the model…' : 'Run it and show me'}
              </button>
            ) : (
              <button className="btn btn-primary px-4 py-2" onClick={next}>
                Next challenge →
              </button>
            )}
            {!allAnswered && result === null && (
              <span className="self-center text-[0.75rem] text-slate-600">
                Pick a direction for each one first.
              </span>
            )}
          </div>
        </Panel>

        <Panel title="The idea being tested" bodyClass="p-3">
          <p className="mb-3 rounded-lg border border-ink-600/60 bg-ink-850/50 p-2.5 text-[0.85rem] leading-relaxed text-slate-300">
            {challenge.bigIdea}
          </p>
          {result ? (
            <>
              <div className="panel-title mb-1.5">Why</div>
              <p className="text-[0.85rem] leading-relaxed text-slate-300">
                {challenge.explanation}
              </p>
              <p className="mt-3 text-[0.7rem] text-slate-600">
                Patient: {SCENARIO_BY_ID.get(challenge.scenarioId)?.name}
              </p>
            </>
          ) : (
            <p className="text-[0.82rem] leading-relaxed text-slate-500">
              The full mechanism appears once you have committed. Guessing first is
              the point — a prediction you had to defend is remembered; one you
              read is not.
            </p>
          )}
        </Panel>
      </div>
    </div>
  )
}

/** Build the patient, snapshot it, apply the intervention, and run it forward. */
function runChallenge(c: Challenge): Result {
  const scenario = SCENARIO_BY_ID.get(c.scenarioId)!
  const lesion = defaultParams()
  scenario.lesion(lesion)

  let before = healthyBaseline()
  if (scenario.bolus) before = scenario.bolus(before)
  if (scenario.settleMinutes > 0) before = equilibrate(lesion, scenario.settleMinutes, before)

  const treated = { ...lesion }
  c.apply(treated)

  // The saline-bolus challenge changes body fluid rather than a parameter.
  let start = before
  if (c.id === 'saline-bolus') {
    start = { ...before, ecfWater: before.ecfWater + 2, naBody: before.naBody + 154 * 2 }
  }

  const after = step(start, treated, c.runMinutes)
  return { before, after }
}
