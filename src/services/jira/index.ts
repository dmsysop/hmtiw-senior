import axios, { AxiosError } from 'axios'

type Worklog = {
  started: string
  timeSpentSeconds: number
  author?: { accountId: string }
}

// /atlassian é proxy (vite.config.ts e vercel.json): o Jira não libera CORS
const jira = axios.create({ baseURL: '/atlassian/rest/api/3/' })

// e-mail + API token da Atlassian (o SSO não deixa logar com senha)
export const basicAuth = (email: string, apiToken: string) =>
  'Basic ' + btoa(`${email}:${apiToken}`)

// Jira manda "2026-12-14T09:00:00.000-0300"; o Safari só entende "-03:00"
export const parseJiraDate = (text: string) =>
  new Date(text.replace(/([+-]\d{2})(\d{2})$/, '$1:$2'))

// segundos apontados em cada dia do mês (índice = dia - 1)
export const secondsByDay = (
  worklogs: Worklog[],
  accountId: string,
  year: number,
  month: number
) => {
  const days = Array.from({ length: 31 }, () => 0)

  worklogs
    .filter(({ author }) => !author || author.accountId === accountId)
    .forEach(({ started, timeSpentSeconds }) => {
      const date = parseJiraDate(started)
      if (date.getFullYear() === year && date.getMonth() === month)
        days[date.getDate() - 1] += timeSpentSeconds
    })

  return days
}

// valida o login e descobre a conta, para filtrar só os apontamentos dela
export const atlassianAccountId = async (auth: string) => {
  try {
    const { data } = await jira.get<{ accountId: string }>('myself', {
      headers: { Authorization: auth }
    })

    return data.accountId
  } catch {
    return null
  }
}

const isoDate = (date: Date) => date.toLocaleDateString('sv-SE') // yyyy-mm-dd local

// null = login recusado, precisa vincular de novo
// 1) issues com apontamento meu no mês; 2) worklogs de cada uma no período
// ponytail: uma chamada por issue; se o mês tiver centenas de issues, limitar a concorrência
export const jiraSecondsByDay = async (
  auth: string,
  accountId: string,
  year: number,
  month: number
): Promise<number[] | null> => {
  const headers = { Authorization: auth }
  const start = new Date(year, month, 1)
  const end = new Date(year, month + 1, 1)

  try {
    const issueIds: string[] = []
    let nextPageToken: string | undefined

    do {
      const { data } = await jira.get<{
        issues: { id: string }[]
        nextPageToken?: string
      }>('search/jql', {
        headers,
        params: {
          jql: `worklogAuthor = currentUser() AND worklogDate >= "${isoDate(
            start
          )}" AND worklogDate < "${isoDate(end)}"`,
          fields: 'id',
          maxResults: 100,
          nextPageToken
        }
      })
      issueIds.push(...data.issues.map(({ id }) => id))
      nextPageToken = data.nextPageToken
    } while (nextPageToken)

    // ponytail: até 5000 worklogs por issue no mês; acima disso, paginar com startAt
    const worklogs = await Promise.all(
      issueIds.map((id) =>
        jira
          .get<{ worklogs: Worklog[] }>(`issue/${id}/worklog`, {
            headers,
            params: {
              startedAfter: start.getTime(),
              startedBefore: end.getTime(),
              maxResults: 5000
            }
          })
          .then(({ data }) => data.worklogs)
      )
    )

    return secondsByDay(worklogs.flat(), accountId, year, month)
  } catch (error) {
    return (error as AxiosError).response?.status === 401 ? null : []
  }
}
