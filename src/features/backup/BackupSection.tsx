import { useRef, useState } from 'react'
import { Sheet } from '../../app/Sheet'
import { useSetting } from '../../db/settings'
import { downloadFile, todayStamp } from '../../lib/download'
import { parseBackup, summarize, type BackupFile } from './backup'
import { exportBackup, exportCsv, LAST_EXPORT_KEY, markExported, restoreBackup, verifyRoundTrip } from './backupDb'

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export function BackupSection() {
  const lastExportAt = useSetting<string | null>(LAST_EXPORT_KEY, null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, setPending] = useState<{ backup: BackupFile; warnings: string[]; name: string } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  async function exportJson() {
    const { file, text } = await exportBackup()
    downloadFile(`fonte-sauvegarde-${todayStamp()}.json`, text, 'application/json')
    await markExported(file.exportedAt)
    setMessage({ ok: true, text: 'Sauvegarde téléchargée. Gardez-la hors du téléphone (cloud, ordinateur).' })
  }

  async function exportSets() {
    downloadFile(`fonte-series-${todayStamp()}.csv`, await exportCsv(), 'text/csv;charset=utf-8')
    setMessage({ ok: true, text: 'Fichier CSV téléchargé (ouvrable dans Excel ou Sheets).' })
  }

  async function check() {
    const r = await verifyRoundTrip()
    setMessage({ ok: r.ok, text: r.ok ? `Sauvegarde vérifiée : ${r.detail}` : `Problème détecté : ${r.detail}` })
  }

  async function pick(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = '' // permet de rechoisir le même fichier
    if (!file) return
    const result = parseBackup(await file.text())
    if (!result.ok) return setMessage({ ok: false, text: `Import impossible : ${result.error}` })
    setMessage(null)
    setPending({ backup: result.backup, warnings: result.warnings, name: file.name })
  }

  return (
    <>
      <h2>Sauvegarde</h2>
      <p className="hint">
        {lastExportAt ? `Dernière sauvegarde : ${fmtDateTime(lastExportAt)}.` : "Aucune sauvegarde pour l'instant."} Les données ne
        vivent que sur ce téléphone : exportez-les régulièrement.
      </p>
      <div className="stack">
        <button className="big-btn" onClick={exportJson}>Exporter mes données (JSON)</button>
        <button className="big-btn secondary" onClick={exportSets}>Exporter les séries (CSV)</button>
        <button className="big-btn secondary" onClick={() => fileInput.current?.click()}>Importer une sauvegarde</button>
        <button className="big-btn secondary" onClick={check}>Tester la sauvegarde</button>
      </div>
      <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {message && <p className={message.ok ? 'notice ok' : 'notice err'} role="status">{message.text}</p>}
      {pending && <ImportSheet {...pending} onClose={() => setPending(null)} />}
    </>
  )
}

function ImportSheet({ backup, warnings, name, onClose }: { backup: BackupFile; warnings: string[]; name: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const s = summarize(backup.data)

  async function run() {
    setBusy(true)
    try {
      await restoreBackup(backup)
      location.hash = '#/accueil'
      location.reload()
    } catch (e) {
      setError(`La restauration a échoué, rien n'a été modifié (${e instanceof Error ? e.message : 'erreur inconnue'}).`)
      setBusy(false)
    }
  }

  return (
    <Sheet title="Restaurer cette sauvegarde ?" onClose={onClose}>
      <p className="hint">Fichier lu et vérifié : {name}</p>
      <ul className="list">
        <li><span>Exportée le</span><b>{fmtDateTime(backup.exportedAt)}</b></li>
        <li><span>Séances</span><b>{s.workouts}</b></li>
        <li><span>Séries</span><b>{s.sets}</b></li>
        <li><span>Routines</span><b>{s.routines}</b></li>
        <li><span>Exercices créés</span><b>{s.customExercises}</b></li>
        <li><span>Mesures de poids</span><b>{s.bodyMeasures}</b></li>
        {s.heartWorkouts > 0 && <li><span>Séances avec fréquence cardiaque</span><b>{s.heartWorkouts}</b></li>}
      </ul>
      {warnings.length > 0 && <p className="notice err">{warnings.join(' · ')}</p>}
      <p>Vos données actuelles seront <b>remplacées</b> par celles de ce fichier. Exportez-les d'abord si vous voulez pouvoir y revenir.</p>
      {error && <p className="notice err" role="alert">{error}</p>}
      <button className="big-btn danger-fill" disabled={busy} onClick={run}>Remplacer mes données</button>
      <button className="big-btn secondary" onClick={onClose}>Annuler</button>
    </Sheet>
  )
}
