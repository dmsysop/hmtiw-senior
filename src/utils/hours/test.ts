import { monthEventsGroup, timeSpent } from '.'

describe('hours', () => {
  it('should return empty hours and minutes when empty events ', () => {
    expect(timeSpent([])).toEqual({ hours: '00', minutes: '00', open: false })
  })

  it('should calculate the time between two dates correctly', () => {
    const dates = [
      new Date('2022-05-08T04:15:00.000Z'),
      new Date('2022-05-08T05:25:00.000Z')
    ]

    expect(timeSpent(dates)).toEqual({
      hours: '01',
      minutes: '10',
      open: false
    })
  })

  it('should calculate when one event and consider open', () => {
    const dates = [new Date('2022-05-08T04:15:00.000Z')]

    expect(timeSpent(dates, new Date('2022-05-08T05:25:00.000Z'))).toEqual({
      hours: '01',
      minutes: '10',
      open: true
    })
  })

  it('should not mutate the events it receives', () => {
    const dates = [new Date('2022-05-08T04:15:00.000Z')]
    timeSpent(dates, new Date('2022-05-08T05:25:00.000Z'))

    expect(dates).toHaveLength(1)
  })
})

describe('monthEventsGroup', () => {
  const at = (day: number, hours: number, minutes: number) => ({
    date: new Date(2026, 11, day, hours, minutes)
  })
  const group = (events: { date: Date }[]) =>
    monthEventsGroup(
      [...events].sort((a, b) => a.date.getTime() - b.date.getTime()),
      2026
    )[11]

  it('leva a saída depois da meia-noite para o dia da entrada', () => {
    const december = group([
      at(10, 9, 20),
      at(10, 12, 7),
      at(10, 13, 24),
      at(10, 17, 31),
      at(10, 22, 16),
      at(11, 1, 8),
      at(11, 9, 12),
      at(11, 13, 25),
      at(11, 14, 40),
      at(11, 19, 25)
    ])

    // 2:47 + 4:07 + 2:52
    expect(december[9].totalHours).toEqual({
      hours: '09',
      minutes: '46',
      open: false
    })
    // 4:13 + 4:45
    expect(december[10].totalHours).toEqual({
      hours: '08',
      minutes: '58',
      open: false
    })
  })

  it('batida esquecida não puxa o dia seguinte', () => {
    const december = group([
      at(10, 9, 0),
      at(10, 12, 0),
      at(10, 13, 0),
      at(11, 8, 0),
      at(11, 12, 0),
      at(11, 13, 0),
      at(11, 17, 0)
    ])

    expect(december[9].totalHours.open).toBe(true)
    expect(december[10].events).toHaveLength(4)
  })
})
