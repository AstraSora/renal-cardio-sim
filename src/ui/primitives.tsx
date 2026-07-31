import type { ReactNode } from 'react'
import { FLAG_ARROW, FLAG_CLASS, flagOf, type Metric } from './ranges'

export function Panel({
  title,
  aside,
  children,
  className = '',
  bodyClass = '',
}: {
  title?: ReactNode
  aside?: ReactNode
  children: ReactNode
  className?: string
  bodyClass?: string
}) {
  return (
    <section className={`panel flex min-h-0 flex-col ${className}`}>
      {title && (
        <header className="panel-head shrink-0">
          <h2 className="panel-title">{title}</h2>
          {aside && <div className="text-[0.7rem] text-slate-400">{aside}</div>}
        </header>
      )}
      <div className={`min-h-0 flex-1 ${bodyClass}`}>{children}</div>
    </section>
  )
}

/**
 * A single measured value with its reference range and out-of-range flag.
 * `delta` shows movement against a frozen comparison point so the student can
 * see direction, which is what the exam actually asks about.
 */
export function Stat({
  metric,
  value,
  delta,
  size = 'md',
}: {
  metric: Metric
  value: number
  delta?: number
  size?: 'sm' | 'md' | 'lg'
}) {
  const flag = flagOf(metric, value)
  const sizes = {
    sm: 'text-lg',
    md: 'text-2xl',
    lg: 'text-4xl',
  }[size]
  const shown = Number.isFinite(value) ? value.toFixed(metric.dp) : '—'
  const meaningful = delta !== undefined && Math.abs(delta) > Math.abs(value) * 0.012

  return (
    <div className="group relative flex flex-col gap-0.5" title={metric.note}>
      <div className="flex items-baseline gap-1.5">
        <span className="text-[0.68rem] font-semibold uppercase tracking-wider text-slate-400">
          {metric.label}
        </span>
        {meaningful && (
          <span
            className={`tnum text-[0.65rem] font-semibold ${
              delta! > 0 ? 'text-emerald-300' : 'text-orange-300'
            }`}
          >
            {delta! > 0 ? '▲' : '▼'}
            {Math.abs(delta!).toFixed(metric.dp)}
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-1">
        <span className={`tnum font-semibold leading-none ${sizes} ${FLAG_CLASS[flag]}`}>
          {shown}
        </span>
        {FLAG_ARROW[flag] && (
          <span className={`text-sm font-bold ${FLAG_CLASS[flag]}`}>{FLAG_ARROW[flag]}</span>
        )}
        <span className="text-[0.68rem] text-slate-500">{metric.unit}</span>
      </div>
      <span className="text-[0.62rem] text-slate-600 tnum">
        {metric.low}–{metric.high}
      </span>
    </div>
  )
}

export function Chip({
  children,
  tone = 'slate',
}: {
  children: ReactNode
  tone?: 'slate' | 'cardiac' | 'renal' | 'hormone' | 'neuro' | 'good' | 'warn' | 'bad'
}) {
  const tones = {
    slate: 'text-slate-400',
    cardiac: 'text-[#ff5470]',
    renal: 'text-[#2dd4bf]',
    hormone: 'text-[#fbbf24]',
    neuro: 'text-[#a78bfa]',
    good: 'text-emerald-400',
    warn: 'text-amber-400',
    bad: 'text-rose-400',
  }[tone]
  return <span className={`chip ${tones}`}>{children}</span>
}

/** Labelled horizontal bar for normalised quantities like hormone levels. */
export function LevelBar({
  label,
  value,
  max = 4,
  color,
  suffix = '×',
  hint,
}: {
  label: string
  value: number
  max?: number
  color: string
  suffix?: string
  hint?: string
}) {
  const pct = Math.min(Math.max(value / max, 0), 1) * 100
  const normalPct = (1 / max) * 100
  return (
    <div className="flex items-center gap-2" title={hint}>
      <span className="w-[5.5rem] shrink-0 text-[0.7rem] text-slate-400">{label}</span>
      <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-ink-700">
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, background: color }}
        />
        {/* Tick marking the normal resting level, so deviation is readable at a glance */}
        <div
          className="absolute top-0 h-full w-px bg-slate-300/60"
          style={{ left: `${normalPct}%` }}
        />
      </div>
      <span className="tnum w-11 shrink-0 text-right text-[0.7rem] text-slate-300">
        {value.toFixed(2)}
        <span className="text-slate-600">{suffix}</span>
      </span>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full items-center justify-center p-6 text-center text-sm text-slate-500">
      {children}
    </div>
  )
}
