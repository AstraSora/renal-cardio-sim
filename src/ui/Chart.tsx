import { useMemo, useRef, useState } from 'react'

/**
 * A small SVG line chart used as a *single-series small multiple*.
 *
 * Deliberately one series per chart: the alternative — several physiological
 * quantities on one plot — would need two y-scales, and a dual-axis chart
 * invents correlations that are not in the data. Small multiples keep one axis
 * per measure and make the shapes comparable anyway.
 */

export interface Series {
  label: string
  color: string
  points: { x: number; y: number }[]
}

interface Band {
  low: number
  high: number
}

const PAD = { top: 10, right: 10, bottom: 16, left: 34 }

function niceTicks(min: number, max: number, count = 3): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return [min]
  const raw = (max - min) / count
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / mag
  const stepMul = norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1
  const step = stepMul * mag
  const start = Math.ceil(min / step) * step
  const out: number[] = []
  for (let v = start; v <= max + step * 0.01; v += step) out.push(Number(v.toFixed(6)))
  return out
}

export function LineChart({
  series,
  band,
  height = 118,
  unit = '',
  dp = 1,
  formatX = (x: number) => x.toFixed(0),
  showLegend,
}: {
  series: Series[]
  /** Shaded normal reference range. */
  band?: Band
  height?: number
  unit?: string
  dp?: number
  formatX?: (x: number) => string
  showLegend?: boolean
}) {
  const ref = useRef<SVGSVGElement>(null)
  const [hoverX, setHoverX] = useState<number | null>(null)
  const W = 460
  const H = height

  const all = series.flatMap((s) => s.points)
  const domain = useMemo(() => {
    if (all.length === 0) return { x0: 0, x1: 1, y0: 0, y1: 1 }
    const xs = all.map((p) => p.x)
    const ys = all.map((p) => p.y)
    let y0 = Math.min(...ys)
    let y1 = Math.max(...ys)
    if (band) {
      y0 = Math.min(y0, band.low)
      y1 = Math.max(y1, band.high)
    }
    const padY = (y1 - y0) * 0.12 || Math.max(Math.abs(y1) * 0.1, 0.5)
    return {
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      y0: y0 - padY,
      y1: y1 + padY,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all.length, series[0]?.points.at(-1)?.x, series[0]?.points.at(-1)?.y, band?.low, band?.high])

  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const sx = (x: number) =>
    PAD.left + ((x - domain.x0) / (domain.x1 - domain.x0 || 1)) * plotW
  const sy = (y: number) =>
    PAD.top + plotH - ((y - domain.y0) / (domain.y1 - domain.y0 || 1)) * plotH

  const ticks = niceTicks(domain.y0, domain.y1, 3)

  const hovered = useMemo(() => {
    if (hoverX == null || all.length === 0) return null
    const xVal = domain.x0 + ((hoverX - PAD.left) / plotW) * (domain.x1 - domain.x0)
    return series.map((s) => {
      let best = s.points[0]
      for (const p of s.points) {
        if (Math.abs(p.x - xVal) < Math.abs(best.x - xVal)) best = p
      }
      return { label: s.label, color: s.color, point: best }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoverX, series, domain.x0, domain.x1, plotW])

  if (all.length < 2) {
    return (
      <div
        className="flex items-center justify-center text-[0.7rem] text-slate-600"
        style={{ height }}
      >
        collecting data…
      </div>
    )
  }

  return (
    <figure className="m-0">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none"
        style={{ height }}
        role="img"
        aria-label={`${series.map((s) => s.label).join(', ')} over time`}
        onPointerMove={(e) => {
          const rect = ref.current?.getBoundingClientRect()
          if (!rect) return
          setHoverX(((e.clientX - rect.left) / rect.width) * W)
        }}
        onPointerLeave={() => setHoverX(null)}
      >
        {band && (
          <rect
            x={PAD.left}
            y={sy(band.high)}
            width={plotW}
            height={Math.max(sy(band.low) - sy(band.high), 1)}
            fill="#3987e5"
            opacity={0.07}
          />
        )}

        {/* Solid hairline grid, one shade off the surface */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={sy(t)}
              y2={sy(t)}
              stroke="#1e2a48"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 5}
              y={sy(t) + 3}
              textAnchor="end"
              fontSize={8.5}
              fill="#64748b"
              className="tnum"
            >
              {t.toFixed(dp)}
            </text>
          </g>
        ))}

        {series.map((s) => {
          const d = s.points
            .map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(2)},${sy(p.y).toFixed(2)}`)
            .join(' ')
          const last = s.points[s.points.length - 1]
          return (
            <g key={s.label}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
              {/* 2px surface ring keeps the endpoint marker readable over the line */}
              <circle cx={sx(last.x)} cy={sy(last.y)} r={3.5} fill={s.color} stroke="#0e1526" strokeWidth={2} />
            </g>
          )
        })}

        {hoverX != null && hovered && (
          <g>
            <line
              x1={hoverX}
              x2={hoverX}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="#7d8db3"
              strokeWidth={1}
            />
            {hovered.map((h) => (
              <circle
                key={h.label}
                cx={sx(h.point.x)}
                cy={sy(h.point.y)}
                r={4}
                fill={h.color}
                stroke="#0e1526"
                strokeWidth={2}
              />
            ))}
          </g>
        )}
      </svg>

      {/* Tooltip lives outside the SVG so it can use normal text styling */}
      {hovered && (
        <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-1 pt-0.5 text-[0.68rem] text-slate-400">
          <span className="tnum text-slate-500">{formatX(hovered[0].point.x)}</span>
          {hovered.map((h) => (
            <span key={h.label} className="flex items-center gap-1">
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ background: h.color }}
                aria-hidden
              />
              <span className="text-slate-400">{h.label}</span>
              <span className="tnum text-slate-200">
                {h.point.y.toFixed(dp)}
                <span className="text-slate-600"> {unit}</span>
              </span>
            </span>
          ))}
        </figcaption>
      )}

      {showLegend && series.length > 1 && !hovered && (
        <figcaption className="flex flex-wrap gap-x-3 px-1 pt-0.5 text-[0.68rem] text-slate-400">
          {series.map((s) => (
            <span key={s.label} className="flex items-center gap-1">
              <span
                className="inline-block h-1.5 w-1.5 rounded-full"
                style={{ background: s.color }}
                aria-hidden
              />
              {s.label}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  )
}

/**
 * A generic XY plot for the mechanism figures — the pressure–volume loop and
 * the Guyton cardiac-output / venous-return diagram. Curves are supplied in
 * data space and mapped once here.
 */
export function XYPlot({
  width = 320,
  height = 240,
  xDomain,
  yDomain,
  xLabel,
  yLabel,
  children,
  xTicks = 4,
  yTicks = 4,
}: {
  width?: number
  height?: number
  xDomain: [number, number]
  yDomain: [number, number]
  xLabel: string
  yLabel: string
  children: (scale: {
    sx: (x: number) => number
    sy: (y: number) => number
    plot: { x: number; y: number; w: number; h: number }
  }) => React.ReactNode
  xTicks?: number
  yTicks?: number
}) {
  const pad = { top: 12, right: 14, bottom: 30, left: 44 }
  const w = width - pad.left - pad.right
  const h = height - pad.top - pad.bottom
  const sx = (x: number) =>
    pad.left + ((x - xDomain[0]) / (xDomain[1] - xDomain[0])) * w
  const sy = (y: number) =>
    pad.top + h - ((y - yDomain[0]) / (yDomain[1] - yDomain[0])) * h

  const xt = niceTicks(xDomain[0], xDomain[1], xTicks)
  const yt = niceTicks(yDomain[0], yDomain[1], yTicks)

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`${yLabel} against ${xLabel}`}>
      {xt.map((t) => (
        <line
          key={`x${t}`}
          x1={sx(t)}
          x2={sx(t)}
          y1={pad.top}
          y2={pad.top + h}
          stroke="#1a2440"
          strokeWidth={1}
        />
      ))}
      {yt.map((t) => (
        <line
          key={`y${t}`}
          x1={pad.left}
          x2={pad.left + w}
          y1={sy(t)}
          y2={sy(t)}
          stroke="#1a2440"
          strokeWidth={1}
        />
      ))}
      {xt.map((t) => (
        <text
          key={`xl${t}`}
          x={sx(t)}
          y={pad.top + h + 12}
          textAnchor="middle"
          fontSize={8.5}
          fill="#64748b"
          className="tnum"
        >
          {t}
        </text>
      ))}
      {yt.map((t) => (
        <text
          key={`yl${t}`}
          x={pad.left - 6}
          y={sy(t) + 3}
          textAnchor="end"
          fontSize={8.5}
          fill="#64748b"
          className="tnum"
        >
          {t}
        </text>
      ))}

      <text
        x={pad.left + w / 2}
        y={height - 3}
        textAnchor="middle"
        fontSize={9}
        fill="#8296b8"
      >
        {xLabel}
      </text>
      <text
        x={10}
        y={pad.top + h / 2}
        textAnchor="middle"
        fontSize={9}
        fill="#8296b8"
        transform={`rotate(-90 10 ${pad.top + h / 2})`}
      >
        {yLabel}
      </text>

      {children({ sx, sy, plot: { x: pad.left, y: pad.top, w, h } })}
    </svg>
  )
}
