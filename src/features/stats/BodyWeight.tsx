import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { LineChart } from '../../app/LineChart'
import { useUndoToast } from '../../app/Toast'
import { db, newId, now } from '../../db/db'
import type { BodyMeasure } from '../../db/types'
import { parseNum } from '../../lib/format'
import { fmtWeight, round2, toDisplay, toKg } from '../../lib/units'
import { useUnit } from '../../lib/useUnit'
import { smoothTrend, type Period, periodStart } from './overview'

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const dayLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** Une mesure par jour au plus : enregistrer deux fois le même jour remplace la première. */
async function saveMeasure(date: string, weightKg: number): Promise<void> {
  const existing = await db.bodyMeasures.where('date').equals(date).first()
  if (existing) await db.bodyMeasures.update(existing.id, { weightKg, updatedAt: now() })
  else await db.bodyMeasures.add({ id: newId(), updatedAt: now(), date, weightKg, bodyFatPct: null })
}

export function BodyWeight({ period }: { period: Period }) {
  const unit = useUnit()
  const showUndo = useUndoToast()
  const all = useLiveQuery(() => db.bodyMeasures.orderBy('date').toArray(), [])
  const [date, setDate] = useState(todayStr())
  const [text, setText] = useState('')

  const value = parseNum(text)
  const existing = all?.find((m) => m.date === date)

  // La tendance se calcule sur tout l'historique (sinon elle repartirait de zéro au début de la période),
  // puis on ne montre que les points de la période.
  const { points, trend } = useMemo(() => {
    const rows = (all ?? []).filter((m): m is BodyMeasure & { weightKg: number } => m.weightKg !== null)
    const smooth = smoothTrend(rows.map((m) => m.weightKg))
    const from = periodStart(period, new Date())
    const keep = rows.map((m, i) => ({ m, i })).filter(({ m }) => !from || new Date(`${m.date}T12:00:00`) >= from)
    return {
      points: keep.map(({ m }) => ({ at: new Date(`${m.date}T12:00:00`).getTime() / 1000, value: round2(toDisplay(m.weightKg, unit)) })),
      trend: keep.map(({ i }) => round2(toDisplay(smooth[i], unit))),
    }
  }, [all, period, unit])

  if (!all) return null

  async function save() {
    if (value === null || value <= 0) return
    await saveMeasure(date, toKg(value, unit))
    setText('')
  }

  async function remove(m: BodyMeasure) {
    await db.bodyMeasures.delete(m.id)
    showUndo('Mesure supprimée', async () => { await db.bodyMeasures.put(m) })
  }

  return (
    <>
      <div className="bw-form">
        <input type="date" aria-label="Date de la mesure" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value || todayStr())} />
        <input
          className="num" type="text" inputMode="decimal" aria-label={`Poids de corps en ${unit}`} placeholder={unit}
          value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()}
        />
        <button className="bw-save" disabled={value === null || value <= 0} onClick={save}>
          {existing ? 'Remplacer' : 'Ajouter'}
        </button>
      </div>
      {existing && existing.weightKg !== null && (
        <p className="hint">Mesure déjà enregistrée ce jour-là : {fmtWeight(existing.weightKg, unit)}.</p>
      )}

      {points.length === 0 ? (
        <p className="empty">Aucune mesure sur la période.</p>
      ) : (
        <LineChart points={points} trend={trend} unit={unit} label="Poids de corps" />
      )}

      {all.length > 0 && (
        <ul className="list bw-list">
          {[...all].reverse().slice(0, 10).map((m) => (
            <li key={m.id}>
              <span>{dayLabel(m.date)}</span>
              <span className="bw-right">
                <b>{m.weightKg === null ? '—' : fmtWeight(m.weightKg, unit)}</b>
                <button className="x-btn" aria-label={`Supprimer la mesure du ${dayLabel(m.date)}`} onClick={() => remove(m)}>✕</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
