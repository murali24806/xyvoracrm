import { formatINR } from '../lib/format'

export type ChartPoint = {
  label: string
  value: number
  color?: string
}

export function RevenueBarChart({ data }: { data: ChartPoint[] }) {
  const max = Math.max(1, ...data.map(d => d.value))
  return (
    <div className="chart-card">
      <div className="row">
        <h3>Revenue by month</h3>
        <span className="muted">Last 6 months</span>
      </div>
      {data.every(d => d.value === 0) ? (
        <p className="muted empty-chart">No recorded payments yet.</p>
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
