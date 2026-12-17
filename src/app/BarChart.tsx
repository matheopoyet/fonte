/** Histogramme léger (sans bibliothèque) : une barre par entrée, la dernière mise en avant. */
export function BarChart({ bars, label }: { bars: { label: string; value: number }[]; label: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value))
  const dense = bars.length > 14 // trop de barres : pas de chiffre au-dessus
  return (
    <div className="bars" role="img" aria-label={label}>
      <div className="bars-plot">
        {bars.map((b, i) => (
          <div className="bar-col" key={i} title={`${b.label} : ${b.value}`}>
            {!dense && <span className="bar-val">{b.value}</span>}
            <div className={`bar${i === bars.length - 1 ? ' last' : ''}`} style={{ height: `${(b.value / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="bars-axis">
        <span>{bars[0]?.label}</span>
        <span>{bars.length > 1 ? bars[bars.length - 1].label : ''}</span>
      </div>
    </div>
  )
}
