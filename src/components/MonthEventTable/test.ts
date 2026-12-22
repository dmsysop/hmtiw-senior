import { parseWatchmanDate } from '../../services/watchman'
import { totalSeconds, worklogsByDay } from '../../services/jira'
import {
  fitWorklogs,
  fteColor,
  ftePercent,
  onCallWorkedMinutes,
  summarizeDay,
  summarizeOnCallDay
} from './summarize'

// 2022-05: dia 2 = segunda, dia 7 = sábado
const workDay = (hours: string, minutes: string, open = false) =>
  summarizeDay(2022, 4, 2, { hours, minutes, open })

describe('summarizeDay', () => {
  it('marca dia aberto sem diferença', () => {
    expect(workDay('05', '00', true)).toEqual({
      differenceLabel: '',
      differenceMinutes: 0,
      color: 'red.400'
    })
  })

  it('marca folga quando não há registros', () => {
    expect(workDay('00', '00').differenceLabel).toBe('Folga')
  })

  it('zera a diferença dentro da tolerância de 10 minutos', () => {
    expect(workDay('08', '10').differenceMinutes).toBe(0)
    expect(workDay('07', '50').differenceMinutes).toBe(0)
  })

  it('calcula débito e crédito fora da tolerância', () => {
    expect(workDay('07', '15')).toMatchObject({
      differenceLabel: '-0:45',
      differenceMinutes: -45,
      color: 'red.400'
    })
    expect(workDay('09', '30')).toMatchObject({
      differenceLabel: '+1:30',
      differenceMinutes: 90,
      color: 'green.400'
    })
  })

  it('conta fim de semana inteiro como extra', () => {
    expect(
      summarizeDay(2022, 4, 7, { hours: '03', minutes: '20', open: false })
    ).toMatchObject({
      differenceLabel: '03:20 (Extra)',
      differenceMinutes: 200
    })
  })
})

describe('sobreaviso', () => {
  it('lê as datas do Watchman', () => {
    expect(parseWatchmanDate('De 03/11/2026, 18:00:00h')).toEqual(
      new Date(2026, 10, 3, 18, 0)
    )
  })

  // terça 03/11/2026, turno das 18h às 08h do dia seguinte
  const shifts = [
    {
      start: parseWatchmanDate('De 03/11/2026, 18:00:00h'),
      end: parseWatchmanDate('Até 04/11/2026, 08:00:00h')
    }
  ]
  const at = (day: number, hours: number, minutes = 0) =>
    new Date(2026, 10, day, hours, minutes)

  it('conta só o que foi batido dentro do turno', () => {
    // 08-12 e 13-19:30: 1h30 depois das 18h
    expect(
      onCallWorkedMinutes(
        [at(3, 8), at(3, 12), at(3, 13), at(3, 19, 30)],
        shifts
      )
    ).toBe(90)
    // manhã seguinte: 07-12 tem 1h antes das 08h; depois das 18h já não é turno
    expect(
      onCallWorkedMinutes([at(4, 7), at(4, 12), at(4, 13), at(4, 19)], shifts)
    ).toBe(60)
  })

  it('tira a hora recebida do dia e aplica a regra normal no restante', () => {
    const summarize = (hours: string, minutes: string, received: number) =>
      summarizeOnCallDay(2026, 10, 3, { hours, minutes, open: false }, received)

    // 9h30 com 1h30 em sobreaviso: 8h normais, nada no saldo
    expect(summarize('09', '30', 90)).toEqual({
      differenceLabel: '1:30 (Recebida)',
      differenceMinutes: 0,
      receivedMinutes: 90,
      color: 'purple.400'
    })
    // 10h com 1h em sobreaviso: sobra 1h de extra normal
    expect(summarize('10', '00', 60)).toMatchObject({
      differenceLabel: '+1:00 · 1:00 (Recebida)',
      differenceMinutes: 60,
      receivedMinutes: 60
    })
    // sem sobreaviso continua igual
    expect(summarize('09', '30', 0)).toMatchObject({
      differenceMinutes: 90,
      receivedMinutes: 0
    })
  })

  it('fim de semana: sobreaviso é recebida, o resto é extra', () => {
    // sábado 07/11/2026
    expect(
      summarizeOnCallDay(
        2026,
        10,
        7,
        { hours: '03', minutes: '00', open: false },
        120
      )
    ).toMatchObject({
      differenceLabel: '01:00 (Extra) · 2:00 (Recebida)',
      differenceMinutes: 60,
      receivedMinutes: 120
    })
  })
})

describe('FTE', () => {
  const seconds = (h: number, m: number, s = 0) => h * 3600 + m * 60 + s

  // valores do relatório de dezembro/2026
  it('bate com o relatório Jira × Senior', () => {
    expect(ftePercent(seconds(7, 2, 22), 8 * 60 + 44)).toBe(81)
    expect(ftePercent(seconds(8, 49, 20), 6 * 60 + 54)).toBe(128)
    expect(ftePercent(seconds(4, 18, 30), 60 + 45)).toBe(246)
    expect(ftePercent(seconds(85, 12, 21), 111 * 60 + 4)).toBe(77)
  })

  it('sem horas na Senior não divide por zero', () => {
    expect(ftePercent(seconds(2, 0), 0)).toBe(0)
  })

  it('agrupa os worklogs por dia, só da conta vinculada', () => {
    const log = (started: string, seconds: number, accountId = 'me') => ({
      key: 'GT-1',
      summary: 'Tarefa',
      started,
      timeSpentSeconds: seconds,
      author: { accountId }
    })
    const days = worklogsByDay(
      [
        log('2026-12-14T14:00:00.000-0300', 1800),
        log('2026-12-14T09:00:00.000-0300', 3600),
        log('2026-12-14T10:00:00.000-0300', 999, 'other'),
        log('2026-11-30T10:00:00.000-0300', 999)
      ],
      'me',
      2026,
      11
    )

    expect(totalSeconds(days[13])).toBe(5400)
    expect(days.flat()).toHaveLength(2)
    // em ordem de início, para a lista do dia
    expect(days[13].map(({ seconds }) => seconds)).toEqual([3600, 1800])
  })
})

describe('cor do FTE', () => {
  it('abaixo de 80% fica vermelho', () => {
    expect(fteColor(79)).toBe('red.500')
    expect(fteColor(80)).toBe('green.400')
  })
})

describe('fitWorklogs', () => {
  const at = (day: number, hours: number, minutes = 0) =>
    new Date(2026, 11, day, hours, minutes)
  const log = (key: string, started: Date, minutes: number) => ({
    key,
    started,
    seconds: minutes * 60
  })

  // dia 10: 09:20-12:07, 13:24-17:31, 22:16-01:08
  const punches = [
    at(10, 9, 20),
    at(10, 12, 7),
    at(10, 13, 24),
    at(10, 17, 31),
    at(10, 22, 16),
    at(11, 1, 8)
  ]

  it('mostra quanto de cada intervalo batido cada apontamento consome', () => {
    const gt1 = log('GT-1', at(10, 9, 30), 90)
    const gt2 = log('GT-2', at(10, 11, 30), 60) // passa do almoço: 23 min fora
    const gt3 = log('GT-3', at(10, 23), 60) // depois da meia-noite batida
    const { intervals, outside } = fitWorklogs(punches, [gt1, gt2, gt3])

    expect(intervals).toHaveLength(3)
    expect(intervals[0].items.map(({ seconds }) => seconds / 60)).toEqual([
      90, 37
    ])
    expect(intervals[0].freeSeconds / 60).toBe(167 - 127)
    expect(intervals[1].items).toHaveLength(0)
    expect(intervals[1].freeSeconds / 60).toBe(4 * 60 + 7)
    expect(intervals[2].items[0].seconds / 60).toBe(60)
    expect(outside).toEqual([{ worklog: gt2, seconds: 23 * 60 }])
  })

  it('apontamentos sobrepostos não contam o mesmo tempo duas vezes como coberto', () => {
    const { intervals } = fitWorklogs(
      [at(1, 8), at(1, 12)],
      [log('A', at(1, 8), 120), log('B', at(1, 9), 120)]
    )

    expect(intervals[0].freeSeconds / 60).toBe(60)
  })

  it('entrada sem saída só conta com openUntil (dia em andamento)', () => {
    const open = [at(1, 8)]
    const worklogs = [log('A', at(1, 8), 60)]

    expect(fitWorklogs(open, worklogs).intervals).toHaveLength(0)
    expect(
      fitWorklogs(open, worklogs, at(1, 10)).intervals[0].freeSeconds / 60
    ).toBe(60)
  })
})
