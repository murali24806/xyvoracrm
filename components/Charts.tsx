import { formatINR } from '../lib/format'

export type ChartPoint = {
  label: string
  value: number
  color?: string
}

const DEFAULT_PALETTE = ['#1e3a5f', '#3b82f6', '#0f766e', '#f59e0b', '#7c3aed', '#e11d48', '#0284c7']

export function RevenueBarChart({ data }: { data: ChartPoint[] }) {
  const max = Math.max(1, ...data.map(d => d.value))
  return (
    <div className="chart-card">
      <div className="row">
        <h3>Revenue by month</h3>
        <span className="muted">Last 6 months</span>
      </div>
      {data.every(d => d.value === 0) ? (
        <div className="bar-chart muted-empty">
          {data.map(d => (
            <div className="bar-col" key={d.label}>
              <div className="bar-track">
                <div className="bar-fill muted-bar" style={{ height: '14%' }} />
              </div>
              <span className="bar-lbl">{d.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="bar-chart">
          {data.map(d => {
            const pct = Math.max(6, Math.round((d.value / max) * 100))
            return (
              <div className="bar-col" key={d.label} title={`${d.label}: ${formatINR(d.value)}`}>
                <span className="bar-val">{d.value > 0 ? formatINR(d.value) : '—'}</span>
                <div className="bar-track">
                  <div className="bar-fill" style={{ height: `${pct}%` }} />
                </div>
                <span className="bar-lbl">{d.label}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function DonutPieChart({
  title,
  data,
  centerLabel,
  formatValue,
}: {
  title: string
  data: ChartPoint[]
  centerLabel?: string
  formatValue?: (v: number) => string
}) {
  const nonZero = data.filter(d => d.value > 0)
  const total = nonZero.reduce((s, d) => s + d.value, 0)
  const radius = 52
  const circumference = 2 * Math.PI * radius
  let cumulative = 0

  return (
    <div className="chart-card">
      <div className="row">
        <h3>{title}</h3>
        <span className="tag">{formatValue ? formatValue(total) : `${total} total`}</span>
      </div>

      {total <= 0 ? (
        <div className="donut-layout">
          <div className="donut-svg-wrap">
            <svg viewBox="0 0 140 140" className="donut-svg" aria-hidden="true">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#e2e8f0"
                strokeWidth="18"
              />
            </svg>
            <div className="donut-center">
              <strong>0</strong>
              <small>{centerLabel || 'Total'}</small>
            </div>
          </div>
          <p className="muted" style={{ fontSize: '0.86rem' }}>
            No data yet — charts update automatically as records are added.
          </p>
        </div>
      ) : (
        <div className="donut-layout">
          <div className="donut-svg-wrap">
            <svg viewBox="0 0 140 140" className="donut-svg" role="img" aria-label={title}>
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke="#e8eff7"
                strokeWidth="18"
              />
              {nonZero.map((seg, i) => {
                const frac = seg.value / total
                const dash = frac * circumference
                const offset = -cumulative * circumference
                cumulative += frac
                const color = seg.color || DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]
                return (
                  <circle
                    key={seg.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={color}
                    strokeWidth="18"
                    strokeDasharray={`${Math.max(1.5, dash - 2)} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                    transform="rotate(-90 70 70)"
                    className="donut-seg"
                  />
                )
              })}
            </svg>
            <div className="donut-center">
              <strong>{formatValue ? formatValue(total) : total}</strong>
              <small>{centerLabel || 'Total'}</small>
            </div>
          </div>

          <div className="donut-legend">
            {nonZero.map((seg, i) => {
              const pct = Math.round((seg.value / total) * 100)
              const color = seg.color || DEFAULT_PALETTE[i % DEFAULT_PALETTE.length]
              return (
                <div className="donut-legend-row" key={seg.label}>
                  <span className="donut-dot" style={{ background: color }} />
                  <span className="donut-lbl">{seg.label}</span>
                  <strong className="donut-val">
                    {formatValue ? formatValue(seg.value) : seg.value}
                  </strong>
                  <span className="donut-pct">{pct}%</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

export function HorizontalSourceChart({ title, data }: { title: string; data: ChartPoint[] }) {
  const total = Math.max(1, data.reduce((s, d) => s + d.value, 0))
  return (
    <div className="chart-card">
      <div className="row">
        <h3>{title}</h3>
        <span className="muted">{data.reduce((s, d) => s + d.value, 0)} total</span>
      </div>
      {data.length === 0 ? (
        <p className="muted empty-chart">No records yet.</p>
      ) : (
        <div className="hbar-list">
          {data.map(d => {
            const pct = Math.round((d.value / total) * 100)
            return (
              <div className="hbar-item" key={d.label}>
                <div className="row">
                  <span className="hbar-name">{d.label}</span>
                  <span className="muted">
                    {d.value} ({pct}%)
                  </span>
                </div>
                <div className="bar">
                  <i style={{ width: `${Math.max(4, pct)}%`, background: d.color || 'var(--acc)' }} />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
