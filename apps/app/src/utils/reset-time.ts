import { format, isToday } from 'date-fns'

export const formatResetTime = (at: number) =>
  format(at, isToday(at) ? 'HH:mm' : 'MMM d, HH:mm')
