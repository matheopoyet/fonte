import { useState } from 'react'
import { Sheet } from '../../app/Sheet'
import { db, newId, now } from '../../db/db'
import type { Exercise, InputType } from '../../db/types'
import { EQUIPMENT, INPUT_TYPES, MUSCLES } from './labels'
import { normalize } from './search'

/** Création (exercise = null) ou modification d'un exercice, avec archivage. */
export function ExerciseForm({ exercise, all, onClose }: { exercise: Exercise | null; all: Exercise[]; onClose: () => void }) {
  const [name, setName] = useState(exercise?.name ?? '')
  const [primary, setPrimary] = useState(exercise?.primaryMuscle ?? MUSCLES[0])
  const [secondary, setSecondary] = useState<string[]>(exercise?.secondaryMuscles ?? [])
  const [equipment, setEquipment] = useState(exercise?.equipment ?? EQUIPMENT[0])
  const [inputType, setInputType] = useState<InputType>(exercise?.inputType ?? 'weight_reps')

  const trimmed = name.trim()
  const duplicate = all.some((e) => e.id !== exercise?.id && normalize(e.name) === normalize(trimmed))
  const canSave = trimmed.length > 0 && !duplicate

  const toggle = (m: string) => setSecondary((s) => (s.includes(m) ? s.filter((x) => x !== m) : [...s, m]))

  async function save() {
    const fields = {
      name: trimmed, primaryMuscle: primary, secondaryMuscles: secondary.filter((m) => m !== primary),
      equipment, inputType, updatedAt: now(),
    }
    if (exercise) await db.exercises.update(exercise.id, fields)
    else await db.exercises.add({ id: newId(), ...fields, isCustom: true, archived: false })
    onClose()
  }

  async function toggleArchive() {
    if (!exercise) return
    await db.exercises.update(exercise.id, { archived: !exercise.archived, updatedAt: now() })
    onClose()
  }

  return (
    <Sheet title={exercise ? 'Modifier l\'exercice' : 'Nouvel exercice'} onClose={onClose}>
      <label className="field">
        Nom
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Développé décliné" autoFocus={!exercise} />
        {duplicate && <small className="error">Un exercice porte déjà ce nom.</small>}
      </label>

      <label className="field">
        Muscle principal
        <select value={primary} onChange={(e) => setPrimary(e.target.value)}>
          {MUSCLES.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>

      <div className="field">
        Muscles secondaires
        <div className="chips wrap">
          {MUSCLES.filter((m) => m !== primary).map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={secondary.includes(m)} onClick={() => toggle(m)}>{m}</button>
          ))}
        </div>
      </div>

      <label className="field">
        Matériel
        <select value={equipment} onChange={(e) => setEquipment(e.target.value)}>
          {EQUIPMENT.map((m) => <option key={m}>{m}</option>)}
        </select>
      </label>

      <label className="field">
        Type de saisie
        <select value={inputType} onChange={(e) => setInputType(e.target.value as InputType)}>
          {INPUT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </label>

      <button className="big-btn" disabled={!canSave} onClick={save}>Enregistrer</button>
      {exercise && (
        <>
          <button className="big-btn secondary" onClick={toggleArchive}>
            {exercise.archived ? 'Désarchiver' : 'Archiver'}
          </button>
          <p className="hint">Un exercice n'est jamais supprimé : archivé, il disparaît des listes mais l'historique reste intact.</p>
        </>
      )}
    </Sheet>
  )
}
