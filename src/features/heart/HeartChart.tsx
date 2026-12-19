import { useLiveQuery } from 'dexie-react-hooks'
import { formatDuration } from '../../lib/calc'
import { loadHeart } from './heartDb'
import { SAMPLE_EVERY_S, segments, summarizeHeart, yRange, type Sample } from './heartMath'

const W = 320, H = 150, L = 34, R = 8, T = 8, B = 22

/** Courbe de fréquence cardiaque en SVG : l'axe horizontal est le temps écoulé depuis le début de la séance. */
function HeartChart({ samples, durationS }: { samples: Sample[]; durationS: number }) {
  const summary = summarizeHeart(samples)
  if (!summary) return null
  const { lo, hi } = yRange(summary)
  const xMax = Math.max(durationS, samples[samples.length - 1][0], 1)
  const x = (t: number) => L + (t / xMax) * (W - L - R)
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  const yTicks = [lo, (lo + hi) / 2, hi]
  const xTicks = [0, xMax / 2, xMax]
  const clock = (s: number) => formatDuration(Math.round(s) * 1000) // même format que le chrono de la séance

  return (
    <svg className="heart-chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Courbe de fréquence cardiaque, de ${summary.min} à ${summary.max} battements par minute`}>
      {yTicks.map((v) => (
        <g key={v}>
          <line className="heart-grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
          <text className="heart-axis" x={L - 4} y={y(v) + 4} textAnchor="end">{v}</text>
        </g>
      ))}
      {xTicks.map((t, i) => (
        <text key={t} className="heart-axis" x={x(t)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{clock(t)}</text>
      ))}
      {segments(samples).map((seg, i) => seg.length === 1
        ? <circle key={i} className="heart-dot" cx={x(seg[0][0])} cy={y(seg[0][1])} r="2.5" />
        : <polyline key={i} className="heart-line" points={seg.map(([t, v]) => `${x(t).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />)}
    </svg>
  )
}

/** Fiche cardiaque d'une séance terminée : moyenne, maximum, minimum et courbe. Rien si aucune mesure. */
export function HeartCard({ workoutId, durationS }: { workoutId: string; durationS: number }) {
  const record = useLiveQuery(() => loadHeart(workoutId), [workoutId])
  const summary = record ? summarizeHeart(record.samples) : null
  if (!record || !summary) return null
  return (
    <section className="card heart-card">
      <div className="card-head"><h2>❤️ Fréquence cardiaque</h2></div>
      <div className="tiles heart-tiles">
        <div className="tile"><small>Moyenne</small><b>{summary.avg} bpm</b></div>
        <div className="tile"><small>Maximum</small><b>{summary.max} bpm</b></div>
        <div className="tile"><small>Minimum</small><b>{summary.min} bpm</b></div>
      </div>
      <HeartChart samples={record.samples} durationS={durationS} />
      <p className="hint">Mesurée sur {formatDuration(summary.count * SAMPLE_EVERY_S * 1000)} de la séance.</p>
    </section>
  )
}
