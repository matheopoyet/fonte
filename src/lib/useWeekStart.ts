import { useSetting } from '../db/settings'
import type { WeekStart } from '../features/stats/weeks'

export const WEEK_START_KEY = 'weekStart'

/** Premier jour de la semaine choisi dans les réglages (lundi par défaut). */
export const useWeekStart = () => useSetting<WeekStart>(WEEK_START_KEY, 'monday')
