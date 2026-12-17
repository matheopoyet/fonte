import { useEffect, useMemo, useRef, useState } from 'react'
import uPlot from 'uplot'
import 'uplot/dist/uPlot.min.css'
import { useSetting } from '../db/settings'
import { formatNumber } from '../lib/format'

const HEIGHT = 220
const day = (sec: number) => new Date(sec * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' })

/**
 * Courbe simple (uPlot) : un point par date. En survolant ou touchant la courbe,
 * la valeur du point s'affiche sous le graphique ; par défaut, le dernier point.
 */
export function LineChart({ points, trend, unit, label }: {
  points: { at: number; value: number }[]
  /** Courbe lissée (même abscisses que `points`) : les mesures brutes passent alors en simples points. */
  trend?: number[]
  unit: string
  label: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const theme = useSetting('theme', 'auto') // redessine quand le thème change (les couleurs sont lues au tracé)
  const [hover, setHover] = useState<number | null>(null)
  const xs = useMemo(() => points.map((p) => p.at), [points])
  const ys = useMemo(() => points.map((p) => p.value), [points])
  const data = useMemo<uPlot.AlignedData>(() => (trend ? [xs, ys, trend] : [xs, ys]), [xs, ys, trend])

  useEffect(() => {
    const el = box.current
    if (!el || points.length === 0) return
    const css = getComputedStyle(document.documentElement)
    const accent = css.getPropertyValue('--accent-text').trim()
    const muted = css.getPropertyValue('--muted').trim()
    const line = css.getPropertyValue('--line').trim()
    const axis = { stroke: muted, grid: { stroke: line, width: 1 }, ticks: { stroke: line, width: 1 } }

    const plot = new uPlot({
      width: el.clientWidth,
      height: HEIGHT,
      legend: { show: false },
      cursor: { points: { size: 9, fill: accent }, drag: { x: false, y: false } },
      scales: { x: { time: true } },
      axes: [
        { ...axis, values: (_u, splits) => splits.map((s) => new Date(s * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })) },
        { ...axis, size: 52 },
      ],
      series: trend
        ? [{}, { label, stroke: muted, width: 0, points: { show: true, size: 6, fill: muted } }, { label: 'Tendance', stroke: accent, width: 3, points: { show: false } }]
        : [{}, { label, stroke: accent, width: 2, points: { show: true, size: 7, fill: accent } }],
      hooks: { setCursor: [(u) => setHover(u.cursor.idx ?? null)] },
    }, data, el)

    const ro = new ResizeObserver(() => plot.setSize({ width: el.clientWidth, height: HEIGHT }))
    ro.observe(el)
    return () => { ro.disconnect(); plot.destroy() }
  }, [data, trend, label, points.length, theme])

  if (points.length === 0) return <p className="empty">Pas encore de données.</p>

  const shown = points[hover ?? points.length - 1]
  const first = points[0]
  const last = points[points.length - 1]
  const dec = unit === 'kg' || unit === 'lb' ? 1 : 0
  const fmt = (v: number) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: dec }).format(v)}${unit ? ' ' + unit : ''}`

  return (
    <div className="chart">
      <div ref={box} className="chart-box" role="img" aria-label={`Courbe : ${label}`} />
      <p className="chart-readout">
        <b>{fmt(shown.value)}</b> <span className="muted">le {day(shown.at)}</span>
        {trend && <span className="muted"> · tendance {fmt(trend[hover ?? points.length - 1])}</span>}
      </p>
      {points.length > 1 && (
        <p className="hint">
          {day(first.at)} : {fmt(first.value)} → {day(last.at)} : {fmt(last.value)}
          {' '}({last.value >= first.value ? '+' : '−'}{formatNumber(Math.abs(Math.round((last.value - first.value) * 10) / 10))}{unit ? ' ' + unit : ''})
        </p>
      )}
    </div>
  )
}
