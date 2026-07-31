import { Suspense, lazy } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'

const Home = lazy(() => import('./routes/Home'))
const Simulator = lazy(() => import('./routes/Simulator'))
const Loops = lazy(() => import('./routes/Loops'))
const Drugs = lazy(() => import('./routes/Drugs'))
const Cases = lazy(() => import('./routes/Cases'))
const Reference = lazy(() => import('./routes/Reference'))

const NAV = [
  { to: '/sim', label: 'Simulator', hint: 'Perturb a patient and watch the loops respond' },
  { to: '/cases', label: 'Cases', hint: 'Predict the arrows, then check yourself' },
  { to: '/loops', label: 'Loops', hint: 'The feedback circuits, drawn out' },
  { to: '/drugs', label: 'Pharmacology', hint: 'Every agent, by mechanism' },
  { to: '/reference', label: 'Reference', hint: 'Equations, arrow tables, normal values' },
]

export default function App() {
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-30 border-b border-ink-600/60 bg-ink-900/85 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] items-center gap-5 px-4 py-2.5">
          <NavLink to="/" className="flex shrink-0 items-center gap-2.5">
            <Logo />
            <div className="leading-tight">
              <div className="text-[0.92rem] font-semibold tracking-tight text-slate-100">
                Cardiorenal Sim
              </div>
              <div className="text-[0.62rem] uppercase tracking-[0.16em] text-slate-500">
                Systems thinking for Step 1
              </div>
            </div>
          </NavLink>

          <nav className="ml-auto flex flex-wrap items-center gap-1">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                title={n.hint}
                className={({ isActive }) =>
                  `rounded-lg px-2.5 py-1.5 text-[0.82rem] font-medium transition-colors ${
                    isActive
                      ? 'bg-ink-600/80 text-slate-100'
                      : 'text-slate-400 hover:bg-ink-700/60 hover:text-slate-200'
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-4">
        <Suspense
          fallback={
            <div className="flex h-[60vh] items-center justify-center text-sm text-slate-500">
              Loading…
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/sim" element={<Simulator />} />
            <Route path="/cases" element={<Cases />} />
            <Route path="/loops" element={<Loops />} />
            <Route path="/drugs" element={<Drugs />} />
            <Route path="/drugs/:id" element={<Drugs />} />
            <Route path="/reference" element={<Reference />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      <footer className="border-t border-ink-700/60 px-4 py-3">
        <div className="mx-auto max-w-[1600px] text-[0.7rem] leading-relaxed text-slate-600">
          A study tool, not a clinical tool. The physiology engine is a simplified
          lumped-parameter model — it is built to make the direction and the
          mechanism right, not to predict any individual patient. Always check
          against your primary sources.
        </div>
      </footer>
    </div>
  )
}

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden>
      <circle cx="14" cy="14" r="13" fill="none" stroke="#223052" strokeWidth="1.5" />
      <path
        d="M3 15 h4.2 l2-5.2 l2.8 9.6 l2.6-7 l2 2.6 H21"
        fill="none"
        stroke="#e66767"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="22.5" cy="15" r="2.6" fill="none" stroke="#199e70" strokeWidth="1.8" />
    </svg>
  )
}
