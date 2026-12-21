import { ClockingEvent, WorkingHours } from '../../hooks/useSenior/types'
import { twoDigits } from '../format'

const isOdd = (value: number) => value % 2 !== 0

// maior intervalo entre a entrada antes da meia-noite e a saída depois dela
const maxShiftGapMs = 12 * 60 * 60 * 1000

export const timeSpent = (events: Date[], currentDate?: Date): WorkingHours => {
  const open = isOdd(events.length)

  if (events.length === 0) {
    return { hours: twoDigits(0), minutes: twoDigits(0), open }
  }

  const pairs = open ? [...events, currentDate ?? new Date()] : events

  let time = 0

  for (let i = 0; i < pairs.length; i = i + 2) {
    time += (pairs[i + 1].getTime() - pairs[i].getTime()) / 1000
  }

  const hours = time / 3600
  const minutes = (hours % 1) * 60

  return {
    hours: twoDigits(Math.floor(hours)),
    minutes: twoDigits(Math.floor(minutes)),
    open
  }
}

export const monthEventsGroup = (
  clockingEvents: ClockingEvent[],
  year: number
) => {
  const days = Array.from({ length: 12 }, () =>
    Array.from({ length: 31 }, (): ClockingEvent[] => [])
  )

  clockingEvents
    .filter(({ date }) => date.getFullYear() === year)
    .forEach((event) => {
      days[event.date.getMonth()][event.date.getDate() - 1].push(event)
    })

  // virada de meia-noite: dia ímpar seguido de dia ímpar = a primeira batida
  // do dia seguinte é a saída do anterior (entrou 22:16 do dia 10, saiu 01:08 do 11).
  // Se o seguinte é par, foi batida esquecida e nada muda.
  // ponytail: não cruza a virada do ano (31/12 → 01/01), que fica fora do `year`
  for (let date = new Date(year, 0, 1); date.getFullYear() === year; ) {
    const today = days[date.getMonth()][date.getDate() - 1]
    date = new Date(year, date.getMonth(), date.getDate() + 1)
    if (date.getFullYear() !== year) break
    const tomorrow = days[date.getMonth()][date.getDate() - 1]

    if (
      isOdd(today.length) &&
      isOdd(tomorrow.length) &&
      tomorrow[0].date.getTime() - today[today.length - 1].date.getTime() <=
        maxShiftGapMs
    )
      today.push(tomorrow.shift()!)
  }

  return days.map((month) => {
    return month.map((events, index) => {
      return {
        totalHours: timeSpent(events.map(({ date }) => date)),
        day: index + 1,
        events
      }
    })
  })
}
