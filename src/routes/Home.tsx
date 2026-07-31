import { Link } from 'react-router-dom'
import drugIndex from '../data/drugIndex.json'
import { SCENARIOS } from '../data/scenarios'

const MODES = [
  {
    to: '/sim',
    title: 'Simulator',
    body: 'Pick a patient, give a drug, and watch every loop respond in real time — the pressure–volume loop, the Guyton curves, the nephron, the hormones.',
    accent: '#e66767',
  },
  {
    to: '/cases',
    title: 'Predict the arrows',
    body: 'Commit to a direction before you see the answer. The simulation then runs the intervention and shows you where you were right and where you were not.',
    accent: '#c98500',
  },
  {
    to: '/loops',
    title: 'Feedback loops',
    body: 'Nine circuits drawn as causal diagrams — baroreflex, RAAS, pressure natriuresis, tubuloglomerular feedback, and the vicious cycle of heart failure.',
    accent: '#9085e9',
  },
  {
    to: '/drugs',
    title: 'Pharmacology',
    body: `${drugIndex.length} agents organised by mechanism: target, site of action, adverse effects and the discriminating facts.`,
    accent: '#199e70',
  },
]

export default function Home() {
  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-2xl border border-ink-600/60">
        {/*
          The still is the real content; the loop is decoration. It is muted,
          `playsInline`, and carries the still as its poster, so a viewer who
          blocks autoplay, is on a metered connection, or has asked for reduced
          motion still sees the same image rather than an empty box.
        */}
        <video
          className="motion-reduce:hidden absolute inset-0 h-full w-full object-cover object-right opacity-70"
          poster={`${import.meta.env.BASE_URL}img/hero.png`}
          src={`${import.meta.env.BASE_URL}img/hero.mp4`}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden
          tabIndex={-1}
        />
        <img
          src={`${import.meta.env.BASE_URL}img/hero.png`}
          alt=""
          className="absolute inset-0 hidden h-full w-full object-cover object-right opacity-70 motion-reduce:block"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-900 via-ink-900/85 to-transparent" />
        <div className="relative max-w-2xl px-6 py-12 sm:px-10 sm:py-16">
          <p className="mb-2 text-[0.72rem] font-semibold uppercase tracking-[0.2em] text-slate-400">
            Cardiorenal physiology &amp; pharmacology
          </p>
          <h1 className="mb-3 text-3xl font-semibold leading-tight tracking-tight text-slate-50 sm:text-4xl">
            Stop memorising arrows.
            <br />
            Watch where they come from.
          </h1>
          <p className="mb-6 max-w-xl text-[0.95rem] leading-relaxed text-slate-300">
            A quantitative model of the heart, the circulation and the kidney,
            wired together the way they actually are. Give a loop diuretic and the
            potassium falls because distal sodium delivery rose — not because a
            table said it would.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link to="/sim" className="btn btn-primary px-4 py-2 text-[0.88rem]">
              Open the simulator
            </Link>
            <Link to="/cases" className="btn px-4 py-2 text-[0.88rem]">
              Test yourself
            </Link>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {MODES.map((m) => (
          <Link
            key={m.to}
            to={m.to}
            className="panel group flex flex-col gap-2 p-4 transition-colors hover:border-ink-500"
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: m.accent }}
                aria-hidden
              />
              <h2 className="text-[1.05rem] font-semibold text-slate-100">{m.title}</h2>
              <span className="ml-auto text-slate-600 transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </div>
            <p className="text-[0.86rem] leading-relaxed text-slate-400">{m.body}</p>
          </Link>
        ))}
      </section>

      <section className="panel p-4">
        <h2 className="panel-title mb-3">Patients you can open</h2>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SCENARIOS.filter((s) => s.id !== 'healthy').map((s) => (
            <li key={s.id}>
              <Link
                to="/sim"
                className="flex h-full flex-col gap-1 rounded-lg border border-ink-600/50 bg-ink-850/40 p-2.5 transition-colors hover:border-ink-500"
              >
                <div className="flex items-baseline gap-2">
                  <span className="text-[0.85rem] font-medium text-slate-200">{s.name}</span>
                  <span
                    className={`chip ml-auto shrink-0 ${
                      s.severity === 'severe' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  >
                    {s.severity}
                  </span>
                </div>
                <p className="text-[0.74rem] leading-snug text-slate-500">{s.stem}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel p-4">
        <h2 className="panel-title mb-2">How the model works</h2>
        <div className="grid grid-cols-1 gap-4 text-[0.84rem] leading-relaxed text-slate-400 sm:grid-cols-3">
          <div>
            <h3 className="mb-1 font-medium text-slate-200">Nothing is scripted</h3>
            <p>
              Drugs act only on receptors, transporters and channels. Blood
              pressure, GFR and potassium are worked out from those actions — so
              the simulator can show you <em>why</em>, and can surprise you.
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-medium text-slate-200">Closed loops, real timescales</h3>
            <p>
              The baroreflex responds in seconds, renin in minutes, aldosterone in
              hours, volume over days. Speed up time and watch the fast
              compensation give way to the slow one.
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-medium text-slate-200">Checked against the physiology</h3>
            <p>
              The engine ships with a suite of tests that assert textbook
              behaviour — haemorrhage, every diuretic class, ACE inhibition in
              renal artery stenosis, HFrEF, CKD, SIADH, diabetes insipidus.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
