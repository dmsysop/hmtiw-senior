import {
  Badge,
  Box,
  Flex,
  IconButton,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalHeader,
  ModalOverlay,
  Progress,
  SimpleGrid,
  Stat,
  StatLabel,
  StatNumber,
  Text,
  VStack,
  Wrap,
  WrapItem,
  useColorModeValue
} from '@chakra-ui/react'
import { useState } from 'react'
import { DailyData } from '../../hooks/useSenior/types'
import { MapPinIcon, PunchMap, isLocated } from '../PunchMap'
import { OnCallShift } from '../../services/watchman'
import { JiraWorklog, totalSeconds } from '../../services/jira'
import { JiraTimeline } from './JiraTimeline'
import {
  fteColor,
  fteGoal,
  ftePercent,
  minutesPerHour,
  minutesToHoursAndMinutes,
  onCallWorkedMinutes,
  summarizeOnCallDay
} from './summarize'

export type MonthEventTableProps = {
  data: DailyData[]
  year: number
  month: number
  onCall?: OnCallShift[]
  // apontamentos do Jira por dia (índice = dia - 1)
  jira?: JiraWorklog[][]
}

const formatTime = (date: Date) =>
  date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

// 'red.400' -> 'red', para usar como colorScheme
const scheme = (color: string) => color.split('.')[0]

export const MonthEventTable = ({
  data,
  year,
  month,
  onCall = [],
  jira
}: MonthEventTableProps) => {
  const [mapDay, setMapDay] = useState<DailyData | null>(null)
  const [jiraDay, setJiraDay] = useState<number | null>(null)
  const jiraDayWorklogs = jiraDay === null ? [] : jira?.[jiraDay - 1] ?? []
  const cardBg = useColorModeValue('white', 'gray.700')
  const borderColor = useColorModeValue('gray.200', 'gray.600')
  const mutedColor = useColorModeValue('gray.500', 'gray.400')

  const today = new Date()
  const isCurrentMonth =
    year === today.getFullYear() && month === today.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const lastDay = isCurrentMonth ? today.getDate() : daysInMonth

  // mais recente primeiro: é o que se procura com mais frequência
  const days = data
    .filter(({ day }) => day <= lastDay)
    .map((dailyData) => ({
      ...dailyData,
      onCall: onCall.some(
        ({ start, end }) =>
          start < new Date(year, month, dailyData.day + 1) &&
          end > new Date(year, month, dailyData.day)
      ),
      summary: summarizeOnCallDay(
        year,
        month,
        dailyData.day,
        dailyData.totalHours,
        onCallWorkedMinutes(
          dailyData.events.map(({ date }) => date),
          onCall
        )
      )
    }))
    .reverse()
  const jiraDayData = days.find(({ day }) => day === jiraDay)

  const balanceMinutes = days.reduce(
    (total, { summary }) => total + summary.differenceMinutes,
    0
  )
  const workedMinutes = days.reduce(
    (total, { totalHours: { hours, minutes, open } }) =>
      open ? total : total + Number(hours) * minutesPerHour + Number(minutes),
    0
  )
  const receivedMinutes = days.reduce(
    (total, { summary }) => total + summary.receivedMinutes,
    0
  )
  const onCallMinutes =
    onCall.reduce((total, { hours }) => total + hours, 0) * minutesPerHour
  const workedDays = days.filter(({ events }) => events.length > 0).length

  const seniorMinutes = ({ hours, minutes }: DailyData['totalHours']) =>
    Number(hours) * minutesPerHour + Number(minutes)
  // mesma base do relatório: só dias fechados com batida na Senior
  const jiraSecondsInWorkedDays = days.reduce(
    (total, { day, totalHours }) =>
      totalHours.open || seniorMinutes(totalHours) === 0
        ? total
        : total + totalSeconds(jira?.[day - 1]),
    0
  )

  const stats = [
    {
      label: 'Trabalhado',
      value: minutesToHoursAndMinutes(workedMinutes),
      color: undefined
    },
    {
      label: 'Saldo',
      value:
        (balanceMinutes < 0 ? '-' : '+') +
        minutesToHoursAndMinutes(balanceMinutes),
      color: balanceMinutes < 0 ? 'red.400' : 'green.400'
    },
    { label: 'Dias', value: String(workedDays), color: undefined },
    ...(onCall.length > 0
      ? [
          {
            label: 'Recebidas',
            value: minutesToHoursAndMinutes(receivedMinutes),
            color: 'purple.400'
          },
          {
            label: 'Sobreaviso',
            value: minutesToHoursAndMinutes(onCallMinutes),
            color: undefined
          }
        ]
      : [])
  ]
  const monthFte = ftePercent(jiraSecondsInWorkedDays, workedMinutes)

  return (
    <VStack width="full" spacing="3">
      {jira && (
        <Box
          width="full"
          bg={cardBg}
          borderWidth="2px"
          borderColor={fteColor(monthFte)}
          borderRadius="xl"
          padding="4"
        >
          <Flex alignItems="baseline" justifyContent="space-between">
            <Text color={mutedColor} fontWeight="medium">
              FTE do mês
            </Text>
            <Text fontSize="5xl" fontWeight="bold" color={fteColor(monthFte)}>
              {monthFte}%
            </Text>
          </Flex>
          <Progress
            value={Math.min(monthFte, 100)}
            colorScheme={scheme(fteColor(monthFte))}
            borderRadius="full"
            size="sm"
            marginY="2"
          />
          <Text fontSize="sm" color={mutedColor}>
            Jira{' '}
            {minutesToHoursAndMinutes(Math.floor(jiraSecondsInWorkedDays / 60))}{' '}
            de {minutesToHoursAndMinutes(workedMinutes)} na Senior · meta{' '}
            {fteGoal}%
          </Text>
        </Box>
      )}

      <SimpleGrid
        columns={{ base: 3, md: stats.length }}
        spacing="3"
        width="full"
      >
        {stats.map(({ label, value, color }) => (
          <Stat
            key={label}
            bg={cardBg}
            borderWidth="1px"
            borderColor={borderColor}
            borderRadius="xl"
            padding="3"
            textAlign="center"
          >
            <StatLabel color={mutedColor}>{label}</StatLabel>
            <StatNumber color={color} fontSize={{ base: 'xl', md: '2xl' }}>
              {value}
            </StatNumber>
          </Stat>
        ))}
      </SimpleGrid>

      {days.map((dailyData) => {
        const {
          day,
          events,
          onCall: isOnCall,
          summary,
          totalHours: { hours, minutes, open }
        } = dailyData
        const date = new Date(year, month, day)
        const isToday = isCurrentMonth && day === today.getDate()
        const empty = events.length === 0
        const jiraSeconds = totalSeconds(jira?.[day - 1])
        // clicar no dia abre os apontamentos do Jira
        const openJira = jiraSeconds > 0 ? () => setJiraDay(day) : undefined
        const dayFte = ftePercent(
          jiraSeconds,
          seniorMinutes(dailyData.totalHours)
        )

        return (
          <Flex
            key={day}
            width="full"
            alignItems="center"
            gap="3"
            bg={cardBg}
            borderWidth="1px"
            borderColor={isToday ? 'green.400' : borderColor}
            borderRadius="xl"
            paddingX="3"
            paddingY={empty ? '1' : '3'}
            opacity={empty ? 0.6 : 1}
            {...(openJira && {
              role: 'button',
              tabIndex: 0,
              cursor: 'pointer',
              title: 'Ver apontamentos do Jira',
              _hover: { borderColor: 'blue.400' },
              onClick: openJira,
              onKeyDown: (event: React.KeyboardEvent) =>
                ['Enter', ' '].includes(event.key) && openJira()
            })}
          >
            <VStack spacing="0" minW="10">
              <Text
                fontSize={empty ? 'md' : 'xl'}
                fontWeight="bold"
                color={isOnCall ? 'purple.400' : undefined}
                title={isOnCall ? 'Sobreaviso' : undefined}
              >
                {day}
              </Text>
              <Text fontSize="xs" color={mutedColor} textTransform="uppercase">
                {date.toLocaleDateString('pt-BR', { weekday: 'short' })}
              </Text>
            </VStack>

            <Box flex="1">
              {empty ? (
                <Text fontSize="sm" color={mutedColor}>
                  {summary.differenceLabel || 'Sem registros'}
                </Text>
              ) : (
                <Wrap spacing="1">
                  {events.map((event, index) => (
                    <WrapItem key={event.date.getTime()}>
                      <Badge
                        colorScheme={index % 2 === 0 ? 'green' : 'orange'}
                        variant="subtle"
                        borderRadius="full"
                        paddingX="2"
                        fontSize="sm"
                        fontWeight="medium"
                      >
                        {formatTime(event.date)}
                      </Badge>
                    </WrapItem>
                  ))}
                </Wrap>
              )}
            </Box>

            {!empty && (
              <VStack spacing="1" alignItems="flex-end">
                <Text fontWeight="bold" fontSize="lg">
                  {hours}:{minutes}
                </Text>
                {open ? (
                  <Badge colorScheme={isToday ? 'blue' : 'red'}>
                    {isToday ? 'Em andamento' : 'Incompleto'}
                  </Badge>
                ) : (
                  <Badge colorScheme={scheme(summary.color)}>
                    {summary.differenceLabel}
                  </Badge>
                )}
                {jira && !open && (
                  <Text fontSize="xs" color={mutedColor}>
                    <Badge
                      colorScheme={scheme(fteColor(dayFte))}
                      variant="solid"
                      marginRight="1"
                    >
                      FTE {dayFte}%
                    </Badge>
                    Jira{' '}
                    {minutesToHoursAndMinutes(Math.floor(jiraSeconds / 60))}
                  </Text>
                )}
              </VStack>
            )}

            {events.some(isLocated) && (
              <IconButton
                aria-label={`Ver no mapa as batidas do dia ${day}`}
                title="Ver no mapa"
                size="sm"
                variant="ghost"
                colorScheme="green"
                icon={<MapPinIcon />}
                onClick={(event) => {
                  event.stopPropagation()
                  setMapDay(dailyData)
                }}
              />
            )}
          </Flex>
        )
      })}

      <Modal
        isOpen={mapDay !== null}
        onClose={() => setMapDay(null)}
        size="xl"
        isCentered
      >
        <ModalOverlay backdropFilter="blur(2px)" />
        <ModalContent marginX="4">
          <ModalHeader textTransform="capitalize">
            {mapDay &&
              new Date(year, month, mapDay.day).toLocaleDateString('pt-BR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long'
              })}
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody paddingBottom="6">
            {mapDay && <PunchMap key={mapDay.day} events={mapDay.events} />}
          </ModalBody>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={jiraDay !== null}
        onClose={() => setJiraDay(null)}
        size="xl"
        isCentered
        scrollBehavior="inside"
      >
        <ModalOverlay backdropFilter="blur(2px)" />
        <ModalContent marginX="4">
          <ModalHeader>
            <Text textTransform="capitalize">
              {jiraDay &&
                new Date(year, month, jiraDay).toLocaleDateString('pt-BR', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long'
                })}
            </Text>
            {jiraDayData && (
              <Text fontSize="sm" fontWeight="normal" color={mutedColor}>
                Senior {jiraDayData.totalHours.hours}:
                {jiraDayData.totalHours.minutes} · Jira{' '}
                {minutesToHoursAndMinutes(
                  Math.floor(totalSeconds(jiraDayWorklogs) / 60)
                )}{' '}
                · FTE{' '}
                {ftePercent(
                  totalSeconds(jiraDayWorklogs),
                  seniorMinutes(jiraDayData.totalHours)
                )}
                %
              </Text>
            )}
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody paddingBottom="6">
            {jiraDayData && (
              <JiraTimeline
                punches={jiraDayData.events.map(({ date }) => date)}
                worklogs={jiraDayWorklogs}
                openUntil={
                  isCurrentMonth && jiraDayData.day === today.getDate()
                    ? today
                    : undefined
                }
              />
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </VStack>
  )
}
