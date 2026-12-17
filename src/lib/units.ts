// Les poids sont TOUJOURS stockés en kg. La conversion en livres ne se fait qu'à l'affichage et à la saisie.
export type Unit = 'kg' | 'lb'
export const KG_TO_LB = 2.20462262185

export const toDisplay = (kg: number, unit: Unit) => (unit === 'kg' ? kg : kg * KG_TO_LB)
export const toKg = (value: number, unit: Unit) => (unit === 'kg' ? value : value / KG_TO_LB)

/** Arrondi à 2 décimales, pour que 135 lb saisis (61,2349… kg stockés) se réaffichent « 135 ». */
export const round2 = (n: number) => Math.round(n * 100) / 100

/** « 62,5 kg » ou « 137,8 lb » à partir d'un poids en kg. */
export function fmtWeight(kg: number, unit: Unit, digits = 1): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(toDisplay(kg, unit))} ${unit}`
}
