import { useEffect, useState } from 'react'
import { formatNumber, parseNum } from '../../lib/format'

/**
 * Champ numérique : garde le texte tapé (« 8, » ou « 82. ») tant que l'on écrit, et ne remonte que le nombre.
 * Clavier numérique sur téléphone ; le contenu est sélectionné à l'entrée pour écraser d'un geste.
 */
export function NumberInput({ value, onChange, label, decimal = false, placeholder }: {
  value: number | null
  onChange: (n: number | null) => void
  label: string
  decimal?: boolean
  placeholder?: string
}) {
  const [text, setText] = useState(value === null ? '' : String(value).replace('.', ','))

  // Si la valeur change de l'extérieur (annulation, préremplissage), on suit.
  useEffect(() => {
    if (parseNum(text) !== value) setText(value === null ? '' : formatNumber(value).replace(/\s/g, ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <input
      className="num"
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setText(e.target.value)
        onChange(parseNum(e.target.value))
      }}
    />
  )
}
