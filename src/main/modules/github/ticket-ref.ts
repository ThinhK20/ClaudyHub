import type { GithubSettings } from '@shared/domain'
import { UserError } from '../../errors'

export interface TicketRef {
  owner: string
  repo: string
  number: number
}

const NAME = '[A-Za-z0-9_.-]+'
// The "#" may only be left out of a bare number: "release2" is not ticket 2 of "release".
const SHORT_REF = new RegExp(`^(?:(?:(${NAME})/)?(${NAME}))?#(\\d+)$`)
const ISSUE_PATH = new RegExp(`^/(${NAME})/(${NAME})/(?:issues|pull)/(\\d+)(?:/|$)`)

function toRef(owner: string, repo: string, digits: string): TicketRef {
  const number = Number(digits)
  const isName = (value: string): boolean => new RegExp(`^${NAME}$`).test(value) && !/^\.+$/.test(value)
  if (!isName(owner) || !isName(repo)) {
    throw new UserError('Fill in the organization and product repository under Settings → GitHub, or paste the full issue link.')
  }
  if (!Number.isSafeInteger(number) || number < 1) throw new UserError('That is not a valid ticket number')
  return { owner, repo, number }
}

/**
 * Reads what a tester typed: a github.com issue or pull request link, `owner/repo#123`, `repo#123`, `#123` or `123`.
 * The parts left out come from the saved GitHub settings; a bare number means the product repository.
 */
export function parseTicketRef(input: string, settings: GithubSettings): TicketRef {
  const text = input.trim()
  if (/^https?:\/\//i.test(text)) {
    const url = URL.canParse(text) ? new URL(text) : null
    const match = url && ['github.com', 'www.github.com'].includes(url.hostname) ? ISSUE_PATH.exec(url.pathname) : null
    if (!match) throw new UserError('Only github.com issue and pull request links can be loaded')
    return toRef(match[1]!, match[2]!, match[3]!)
  }
  const match = SHORT_REF.exec(/^\d+$/.test(text) ? `#${text}` : text)
  if (!match) {
    throw new UserError('Enter a ticket number such as 123, or paste a GitHub issue link')
  }
  return toRef(match[1] ?? settings.org.trim(), match[2] ?? settings.sourceRepo.trim(), match[3]!)
}
