import { WorkingHours } from '../../hooks/useSenior/types'
import { twoDigits } from '../../utils/format'

export const expectedHoursPerDay = 8
export const minutesPerHour = 60
export const minutesTolerance = 10

export type DaySummary = {
  differenceLabel: string
  differenceMinutes: number
  color: string
}

const isWeekend = (year: number, month: number, day: number) =>
  [0, 6].includes(new Date(year, month, day).getDay())

const formatMinutesDifference = (minutes: number) => {
  const signal = minutes < 0 ? '-' : '+'
  const absoluteMinutes = Math.abs(minutes)

  return `${signal}${Math.floor(absoluteMinutes / minutesPerHour)}:${twoDigits(
    absoluteMinutes % minutesPerHour
  )}`
}

export const minutesToHoursAndMinutes = (totalMinutes: number) => {
  const absoluteMinutes = Math.abs(totalMinutes)

  return `${Math.floor(absoluteMinutes / minutesPerHour)}:${twoDigits(
    absoluteMinutes % minutesPerHour
  )}`
}

export const summarizeDay = (
  year: number,
  month: number,
  day: number,
  { hours, minutes, open }: WorkingHours
): DaySummary => {
  if (open) {
    return { differenceLabel: '', differenceMinutes: 0, color: 'red.400' }
  }

  const workedMinutes = Number(hours) * minutesPerHour + Number(minutes)

  if (workedMinutes === 0) {
    return { differenceLabel: 'Folga', differenceMinutes: 0, color: 'blue.400' }
  }

  if (isWeekend(year, month, day)) {
    return {
      differenceLabel: `${hours}:${minutes} (Extra)`,
      differenceMinutes: workedMinutes,
      color: 'green.300'
    }
  }

  const difference = workedMinutes - expectedHoursPerDay * minutesPerHour

  if (Math.abs(difference) <= minutesTolerance) {
    return { differenceLabel: '0', differenceMinutes: 0, color: 'blue.400' }
  }

  return {
    differenceLabel: formatMinutesDifference(difference),
    differenceMinutes: difference,
    color: difference < 0 ? 'red.400' : 'green.400'
  }
}

type Shift = { start: Date; end: Date }

// minutos batidos dentro de um turno de sobreaviso (batidas em pares entrada/saída)
export const onCallWorkedMinutes = (events: Date[], shifts: Shift[]) => {
  let milliseconds = 0

  for (let i = 0; i + 1 < events.length; i += 2) {
    shifts.forEach(({ start, end }) => {
      milliseconds += Math.max(
        0,
        Math.min(events[i + 1].getTime(), end.getTime()) -
          Math.max(events[i].getTime(), start.getTime())
      )
    })
  }

  return Math.floor(milliseconds / 60000)
}

// o que foi trabalhado em sobreaviso é hora recebida (paga): sai do total do dia,
// e o restante segue a regra normal (8h em dia útil, tudo extra no fim de semana)
export const summarizeOnCallDay = (
  year: number,
  month: number,
  day: number,
  totalHours: WorkingHours,
  receivedMinutes: number
) => {
  if (totalHours.open || receivedMinutes === 0) {
    return { ...summarizeDay(year, month, day, totalHours), receivedMinutes: 0 }
  }

  const restMinutes = Math.max(
    0,
    Number(totalHours.hours) * minutesPerHour +
      Number(totalHours.minutes) -
      receivedMinutes
  )
  const rest = summarizeDay(year, month, day, {
    hours: twoDigits(Math.floor(restMinutes / minutesPerHour)),
    minutes: twoDigits(restMinutes % minutesPerHour),
    open: false
  })
  const receivedLabel = `${minutesToHoursAndMinutes(
    receivedMinutes
  )} (Recebida)`

  return {
    differenceLabel:
      rest.differenceMinutes === 0
        ? receivedLabel
        : `${rest.differenceLabel} · ${receivedLabel}`,
    differenceMinutes: rest.differenceMinutes,
    receivedMinutes,
    color: 'purple.400'
  }
}

// % FTE do relatório: horas apontadas no Jira ÷ horas batidas na Senior
export const ftePercent = (jiraSeconds: number, seniorMinutes: number) =>
  seniorMinutes > 0 ? Math.round((jiraSeconds / 60 / seniorMinutes) * 100) : 0

export const fteGoal = 80
export const fteColor = (percent: number) =>
  percent < fteGoal ? 'red.500' : 'green.400'

type Worklog = { started: Date; seconds: number }

export type FittedWorklog<W extends Worklog> = {
  worklog: W
  start: Date
  end: Date
  seconds: number
}

// encaixa os apontamentos do Jira nos intervalos batidos na Senior (pares entrada/saída):
// quanto de cada intervalo cada apontamento consome, quanto do intervalo ficou sem
// apontamento e o que foi apontado fora do horário batido.
// openUntil fecha a última entrada sem saída (dia em andamento); sem ele, ela é ignorada.
export const fitWorklogs = <W extends Worklog>(
  punches: Date[],
  worklogs: W[],
  openUntil?: Date
) => {
  const bounds =
    punches.length % 2 === 0
      ? punches
      : openUntil
      ? [...punches, openUntil]
      : punches.slice(0, -1)
  const fittedSeconds = new Map<W, number>()
  const intervals = []

  for (let i = 0; i + 1 < bounds.length; i += 2) {
    const start = bounds[i].getTime()
    const end = bounds[i + 1].getTime()
    const items: FittedWorklog<W>[] = []

    worklogs.forEach((worklog) => {
      const from = Math.max(worklog.started.getTime(), start)
      const to = Math.min(
        worklog.started.getTime() + worklog.seconds * 1000,
        end
      )
      if (to <= from) return

      const seconds = Math.round((to - from) / 1000)
      items.push({ worklog, start: new Date(from), end: new Date(to), seconds })
      fittedSeconds.set(worklog, (fittedSeconds.get(worklog) ?? 0) + seconds)
    })

    // apontamentos podem se sobrepor: o coberto é a união dos trechos
    let covered = 0
    let coveredUntil = start
    ;[...items]
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .forEach(({ start: from, end: to }) => {
        covered += Math.max(
          0,
          to.getTime() - Math.max(from.getTime(), coveredUntil)
        )
        coveredUntil = Math.max(coveredUntil, to.getTime())
      })

    intervals.push({
      start: bounds[i],
      end: bounds[i + 1],
      seconds: Math.round((end - start) / 1000),
      items,
      freeSeconds: Math.round((end - start - covered) / 1000)
    })
  }

  const outside = worklogs
    .map((worklog) => ({
      worklog,
      seconds: worklog.seconds - (fittedSeconds.get(worklog) ?? 0)
    }))
    .filter(({ seconds }) => seconds >= 60)

  return { intervals, outside }
}
