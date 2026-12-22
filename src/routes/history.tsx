import { ChevronLeftIcon, ChevronRightIcon } from '@chakra-ui/icons'
import {
  Button,
  HStack,
  Heading,
  IconButton,
  Input,
  Link,
  Stack,
  Text,
  VStack
} from '@chakra-ui/react'
import { useEffect, useState } from 'react'
import { MonthEventTable } from '../components/MonthEventTable'
import { useSeniorContext } from '../hooks/useSenior'
import { useNotify } from '../hooks/useNotify'
import { OnCallShift, onCallShifts, watchmanLogin } from '../services/watchman'
import {
  JiraWorklog,
  atlassianAccountId,
  basicAuth,
  jiraWorklogsByDay
} from '../services/jira'
import {
  atlassianAccountKey,
  atlassianAuthKey,
  getTokenCookie,
  removeTokenCookie,
  setTokenCookie,
  watchmanTokenKey
} from '../utils/token'

export const History = () => {
  const today = new Date()
  const { monthlyReport, year, setYear } = useSeniorContext()
  const { authenticationError } = useNotify()
  const [month, setMonth] = useState(today.getMonth())

  const [shifts, setShifts] = useState<OnCallShift[]>([])
  // login próprio do Watchman (e-mail), separado do token da Senior
  const [watchmanToken, setWatchmanToken] = useState(
    getTokenCookie(watchmanTokenKey) ?? ''
  )
  const [signingIn, setSigningIn] = useState(false)

  const [jira, setJira] = useState<JiraWorklog[][]>()
  const [jiraAuth, setJiraAuth] = useState(
    getTokenCookie(atlassianAuthKey) ?? ''
  )
  const [accountId, setAccountId] = useState(
    getTokenCookie(atlassianAccountKey) ?? ''
  )
  const [linking, setLinking] = useState(false)
  const jiraLinked = Boolean(jiraAuth && accountId)

  const unlinkJira = () => {
    removeTokenCookie(atlassianAuthKey)
    removeTokenCookie(atlassianAccountKey)
    setJiraAuth('')
    setAccountId('')
  }

  useEffect(() => {
    let stale = false
    setJira(undefined)
    if (!jiraLinked) return

    jiraWorklogsByDay(jiraAuth, accountId, year, month).then((result) => {
      if (stale) return
      if (result) return setJira(result)
      unlinkJira()
    })
    return () => {
      stale = true
    }
  }, [jiraAuth, accountId, year, month])

  const linkJira: React.FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    setLinking(true)
    const auth = basicAuth(
      String(form.get('email')),
      String(form.get('atlassianToken'))
    )
    const id = await atlassianAccountId(auth)
    setLinking(false)

    if (!id) return authenticationError()
    setTokenCookie(id, atlassianAccountKey, 365)
    // API token da Atlassian vale até 1 ano; se for revogado, o 401 desvincula
    setTokenCookie(auth, atlassianAuthKey, 365)
    setAccountId(id)
    setJiraAuth(auth)
  }

  useEffect(() => {
    let stale = false
    setShifts([])
    if (!watchmanToken) return

    onCallShifts(watchmanToken, year, month).then((result) => {
      if (stale) return
      if (result) return setShifts(result)
      removeTokenCookie(watchmanTokenKey)
      setWatchmanToken('')
    })
    return () => {
      stale = true
    }
  }, [watchmanToken, year, month])

  const signInWatchman: React.FormEventHandler<HTMLFormElement> = async (
    event
  ) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)

    setSigningIn(true)
    const token = await watchmanLogin(
      String(form.get('login')),
      String(form.get('password'))
    )
    setSigningIn(false)

    if (!token) return authenticationError()
    setTokenCookie(token, watchmanTokenKey)
    setWatchmanToken(token)
  }

  // só há dados do ano atual e do anterior
  const isFirst = year === today.getFullYear() - 1 && month === 0
  const isLast = year === today.getFullYear() && month === today.getMonth()

  const go = (step: number) => {
    const target = new Date(year, month + step)
    setYear(target.getFullYear())
    setMonth(target.getMonth())
  }

  return (
    <VStack
      width="full"
      maxW="720px"
      paddingX="4"
      paddingY={{ base: '6', md: '12' }}
      spacing="4"
    >
      <HStack width="full" justifyContent="space-between">
        <IconButton
          aria-label="Mês anterior"
          icon={<ChevronLeftIcon boxSize="6" />}
          variant="ghost"
          borderRadius="full"
          isDisabled={isFirst}
          onClick={() => go(-1)}
        />
        <Heading size="md" textTransform="capitalize">
          {new Date(year, month).toLocaleDateString('pt-BR', {
            month: 'long',
            year: 'numeric'
          })}
        </Heading>
        <IconButton
          aria-label="Próximo mês"
          icon={<ChevronRightIcon boxSize="6" />}
          variant="ghost"
          borderRadius="full"
          isDisabled={isLast}
          onClick={() => go(1)}
        />
      </HStack>

      {watchmanToken && (
        <HStack fontSize="sm" color="gray.500">
          <Text>Watchman conectado</Text>
          <Button
            size="xs"
            variant="link"
            onClick={() => {
              removeTokenCookie(watchmanTokenKey)
              setWatchmanToken('')
            }}
          >
            Sair
          </Button>
        </HStack>
      )}

      {!watchmanToken && (
        <form onSubmit={signInWatchman} style={{ width: '100%' }}>
          <VStack width="full" spacing="2">
            <Text fontSize="sm" color="gray.500">
              Entre no Watchman para separar as horas de sobreaviso
            </Text>
            <HStack width="full">
              <Input
                name="login"
                type="email"
                size="sm"
                placeholder="E-mail"
                autoComplete="username"
                isRequired
              />
              <Input
                name="password"
                type="password"
                size="sm"
                placeholder="Senha"
                autoComplete="current-password"
                isRequired
              />
              <Button
                type="submit"
                size="sm"
                paddingX="6"
                isLoading={signingIn}
              >
                Entrar
              </Button>
            </HStack>
          </VStack>
        </form>
      )}

      {jiraLinked && (
        <HStack fontSize="sm" color="gray.500">
          <Text>Jira vinculado</Text>
          <Button size="xs" variant="link" onClick={unlinkJira}>
            Desvincular
          </Button>
        </HStack>
      )}

      {!jiraLinked && (
        <form onSubmit={linkJira} style={{ width: '100%' }}>
          <VStack width="full" spacing="2">
            <Text fontSize="sm" color="gray.500" textAlign="center">
              Vincule a Atlassian para comparar com o Jira e calcular o FTE (
              <Link
                href="https://id.atlassian.com/manage-profile/security/api-tokens"
                isExternal
              >
                gerar API token
              </Link>
              )
            </Text>
            <Stack width="full" direction={{ base: 'column', md: 'row' }}>
              <Input
                name="email"
                type="email"
                size="sm"
                placeholder="E-mail Atlassian"
                autoComplete="username"
                isRequired
              />
              <Input
                name="atlassianToken"
                type="password"
                size="sm"
                placeholder="API token Atlassian"
                isRequired
              />
              <Button type="submit" size="sm" paddingX="6" isLoading={linking}>
                Vincular
              </Button>
            </Stack>
          </VStack>
        </form>
      )}

      <MonthEventTable
        year={year}
        month={month}
        data={monthlyReport[month]}
        onCall={shifts}
        jira={jira}
      />
    </VStack>
  )
}
