import {
  Box,
  Flex,
  Link,
  Text,
  Tooltip,
  VStack,
  useColorModeValue
} from '@chakra-ui/react'
import { JiraWorklog, jiraIssueUrl } from '../../services/jira'
import { fitWorklogs, minutesToHoursAndMinutes } from './summarize'

const palette = ['blue', 'purple', 'teal', 'orange', 'pink', 'cyan', 'yellow']

const time = (date: Date) =>
  date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const duration = (seconds: number) =>
  minutesToHoursAndMinutes(Math.floor(seconds / 60))
const percent = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0

type JiraTimelineProps = {
  punches: Date[]
  worklogs: JiraWorklog[]
  openUntil?: Date
}

// cada intervalo batido na Senior vira uma barra; os apontamentos do Jira
// ocupam o trecho em que caem, e o cinza é o que ficou sem apontamento
export const JiraTimeline = ({
  punches,
  worklogs,
  openUntil
}: JiraTimelineProps) => {
  const borderColor = useColorModeValue('gray.200', 'gray.600')
  const mutedColor = useColorModeValue('gray.500', 'gray.400')
  const trackBg = useColorModeValue('gray.100', 'gray.600')

  const { intervals, outside } = fitWorklogs(punches, worklogs, openUntil)

  // mesma cor para a mesma issue no dia todo
  const keys = [...new Set(worklogs.map(({ key }) => key))]
  const color = (key: string) => palette[keys.indexOf(key) % palette.length]

  const Item = ({
    worklog: { key, summary },
    range,
    seconds,
    share
  }: {
    worklog: JiraWorklog
    range?: string
    seconds: number
    share?: number
  }) => (
    <Flex gap="2" alignItems="center">
      <Box
        width="3"
        height="3"
        borderRadius="full"
        bg={`${color(key)}.400`}
        flexShrink={0}
      />
      <Box flex="1" minW="0">
        <Text fontSize="sm" noOfLines={1} title={summary}>
          <Link
            href={jiraIssueUrl(key)}
            isExternal
            fontWeight="bold"
            color={`${color(key)}.400`}
          >
            {key}
          </Link>{' '}
          {summary}
        </Text>
        {range && (
          <Text fontSize="xs" color={mutedColor}>
            {range}
          </Text>
        )}
      </Box>
      <Text fontSize="sm" fontWeight="bold" whiteSpace="nowrap">
        {duration(seconds)}
        {share !== undefined && (
          <Text as="span" fontWeight="normal" color={mutedColor}>
            {' '}
            · {share}%
          </Text>
        )}
      </Text>
    </Flex>
  )

  return (
    <VStack spacing="3" alignItems="stretch">
      {intervals.length === 0 && (
        <Text fontSize="sm" color={mutedColor}>
          Sem horário batido na Senior neste dia.
        </Text>
      )}

      {intervals.map(({ start, end, seconds, items, freeSeconds }) => (
        <Box
          key={start.getTime()}
          borderWidth="1px"
          borderColor={borderColor}
          borderRadius="lg"
          padding="3"
        >
          <Flex justifyContent="space-between" marginBottom="2">
            <Text fontWeight="bold">
              {time(start)} – {time(end)}
            </Text>
            <Text fontSize="sm" color={mutedColor}>
              {duration(seconds - freeSeconds)} de {duration(seconds)} apontado
            </Text>
          </Flex>

          <Box
            position="relative"
            height="6"
            bg={trackBg}
            borderRadius="md"
            overflow="hidden"
            marginBottom="2"
          >
            {items.map(({ worklog, start: from, end: to }) => (
              <Tooltip
                key={`${worklog.key}-${worklog.started.getTime()}`}
                label={`${worklog.key} · ${time(from)}–${time(to)}`}
                hasArrow
              >
                <Box
                  position="absolute"
                  top="0"
                  bottom="0"
                  left={`${percent(
                    from.getTime() - start.getTime(),
                    end.getTime() - start.getTime()
                  )}%`}
                  width={`${Math.max(
                    1,
                    percent(
                      to.getTime() - from.getTime(),
                      end.getTime() - start.getTime()
                    )
                  )}%`}
                  bg={`${color(worklog.key)}.400`}
                  opacity={0.85}
                  borderRightWidth="1px"
                  borderColor="white"
                />
              </Tooltip>
            ))}
          </Box>

          <VStack spacing="1" alignItems="stretch">
            {items.map(({ worklog, start: from, end: to, seconds: used }) => (
              <Item
                key={`${worklog.key}-${worklog.started.getTime()}`}
                worklog={worklog}
                range={`${time(from)} – ${time(to)}`}
                seconds={used}
                share={percent(used, seconds)}
              />
            ))}
            {freeSeconds >= 60 && (
              <Text fontSize="sm" color={mutedColor}>
                Sem apontamento: {duration(freeSeconds)} ·{' '}
                {percent(freeSeconds, seconds)}%
              </Text>
            )}
          </VStack>
        </Box>
      ))}

      {outside.length > 0 && (
        <Box
          borderWidth="1px"
          borderStyle="dashed"
          borderColor="red.300"
          borderRadius="lg"
          padding="3"
        >
          <Text fontWeight="bold" marginBottom="2">
            Fora do horário batido
          </Text>
          <VStack spacing="1" alignItems="stretch">
            {outside.map(({ worklog, seconds }) => (
              <Item
                key={`${worklog.key}-${worklog.started.getTime()}`}
                worklog={worklog}
                range={`apontado às ${time(worklog.started)}`}
                seconds={seconds}
              />
            ))}
          </VStack>
        </Box>
      )}
    </VStack>
  )
}
