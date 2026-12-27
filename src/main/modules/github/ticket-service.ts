import { z } from 'zod'
import type { GithubSettings, Ticket } from '@shared/domain'
import { LIMITS } from '@shared/schemas'
import { UserError } from '../../errors'
import { parseTicketRef, type TicketRef } from './ticket-ref'

const API = 'https://api.github.com'
const API_VERSION = '2026-03-10'
const TIMEOUT_MS = 15_000
const TRUNCATED = '\n…[truncated]'

export type HttpGet = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>

export interface TicketServiceDeps {
  httpGet: HttpGet
  getSettings: () => GithubSettings
  getToken: () => string | null
}

export interface TicketService {
  load(reference: string): Promise<Ticket>
}

// Only the fields the app uses. GitHub serves pull requests from the issues endpoint too.
const issueSchema = z.object({
  number: z.number().int(),
  title: z.string(),
  html_url: z.url({ protocol: /^https$/ }),
  body: z.string().nullish()
})

function failure(response: Response, ref: TicketRef, hasToken: boolean): UserError {
  const name = `${ref.owner}/${ref.repo}#${ref.number}`
  const { status, headers } = response
  if (status === 401) return new UserError('GitHub rejected the saved access token. It may have expired; save a new one in Settings → GitHub.')
  if (status === 429 || (status === 403 && (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after')))) {
    return new UserError(`GitHub's request limit was reached. Try again later${hasToken ? '' : ', or save an access token in Settings → GitHub'}.`)
  }
  if (status === 403 && headers.has('x-github-sso')) {
    return new UserError(`The saved access token is not authorized for ${ref.owner}'s single sign-on. Authorize it on GitHub, then try again.`)
  }
  if (status === 403) return new UserError(`The saved access token may not read issues in ${ref.owner}/${ref.repo}`)
  if (status === 404) {
    return new UserError(
      hasToken
        ? `${name} was not found, or the saved access token cannot see it`
        : `${name} was not found. If the repository is private, save an access token in Settings → GitHub.`
    )
  }
  if (status === 410) return new UserError(`${name} was deleted, or issues are turned off in that repository`)
  return new UserError(`GitHub could not return ${name} (HTTP ${status})`)
}

/** Read-only access to GitHub tickets. Nothing is ever written to GitHub from here. */
export function createTicketService({ httpGet, getSettings, getToken }: TicketServiceDeps): TicketService {
  return {
    async load(reference) {
      const ref = parseTicketRef(reference, getSettings())
      const token = getToken()
      const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': API_VERSION }
      if (token) headers.Authorization = `Bearer ${token}`

      let response: Response
      let payload: unknown
      try {
        response = await httpGet(`${API}/repos/${ref.owner}/${ref.repo}/issues/${ref.number}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) })
        payload = response.ok ? await response.json() : null
      } catch {
        throw new UserError('Could not reach GitHub. Check your connection and try again.')
      }
      if (!response.ok) throw failure(response, ref, token !== null)

      const issue = issueSchema.safeParse(payload)
      if (!issue.success) throw new UserError('GitHub returned an unexpected answer for this ticket')
      const description = (issue.data.body ?? '').replace(/\r\n/g, '\n').trim()
      return {
        number: issue.data.number,
        url: issue.data.html_url,
        title: issue.data.title.trim().slice(0, LIMITS.runTitle),
        description: description.length > LIMITS.analysis ? description.slice(0, LIMITS.analysis - TRUNCATED.length) + TRUNCATED : description
      }
    }
  }
}
