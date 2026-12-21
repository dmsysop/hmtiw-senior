import Cookie from 'js-cookie'
const tokenLocalKey = 'token-senior'

export const watchmanTokenKey = 'token-watchman'
export const atlassianAuthKey = 'token-atlassian'
export const atlassianAccountKey = 'atlassian-account'

export const setTokenCookie = (
  token: string,
  key = tokenLocalKey,
  expires = 1 // dias
) => {
  Cookie.set(key, token, {
    expires,
    secure: location.protocol === 'https:',
    sameSite: 'strict'
  })
}

export const getTokenCookie = (key = tokenLocalKey) => {
  return Cookie.get(key) ?? null
}

export const removeTokenCookie = (key = tokenLocalKey) => {
  Cookie.remove(key)
}
