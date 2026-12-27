import { describe, expect, it, vi } from 'vitest'
import { LIMITS } from '@shared/schemas'
import { parseTicketRef } from '../../src/main/modules/github/ticket-ref'
import { createTicketService, type HttpGet } from '../../src/main/modules/github/ticket-service'

const SETTINGS = { org: 'acme', sourceRepo: 'app', qaRepo: 'qa' }
const ISSUE = { number: 42, title: ' Fix sign-up ', html_url: 'https://github.com/acme/app/issues/42', body: 'Line one\r\nLine two\r\n', state: 'open' }

function setup(respond: () => Response | Promise<Response>, token: string | null = null) {
  const httpGet = vi.fn<HttpGet>(async () => respond())
  return { httpGet, service: createTicketService({ httpGet, getSettings: () => SETTINGS, getToken: () => token }) }
}

describe('ticket references', () => {
  it.each([
    ['42', 'acme', 'app'],
    [' #42 ', 'acme', 'app'],
    ['qa#42', 'acme', 'qa'],
    ['other/web.site#42', 'other', 'web.site'],
    ['https://github.com/other/web/issues/42', 'other', 'web'],
    ['https://github.com/other/web/issues/42/?x=1#issuecomment-9', 'other', 'web'],
    ['https://www.github.com/other/web/pull/42/files', 'other', 'web']
  ])('reads %s', (input, owner, repo) => {
    expect(parseTicketRef(input, SETTINGS)).toEqual({ owner, repo, number: 42 })
  })

  it.each(['', 'hello', 'release2', '0', '../..#1', 'https://github.com/acme/app', 'https://example.com/acme/app/issues/1', 'https://github.com.evil.test/a/b/issues/1'])(
    'refuses "%s"',
    (input) => {
      expect(() => parseTicketRef(input, SETTINGS)).toThrow()
    }
  )

  it('asks for the settings a bare number needs', () => {
    expect(() => parseTicketRef('42', { ...SETTINGS, org: ' ' })).toThrow('Settings → GitHub')
    expect(parseTicketRef('other/web#42', { org: '', sourceRepo: '', qaRepo: '' }).owner).toBe('other')
  })
})

describe('ticket service', () => {
  it('loads a ticket from the configured repository with the saved token', async () => {
    const { httpGet, service } = setup(() => Response.json(ISSUE), 'secret-token')
    expect(await service.load('42')).toEqual({ number: 42, url: ISSUE.html_url, title: 'Fix sign-up', description: 'Line one\nLine two' })
    const [url, init] = httpGet.mock.calls[0]!
    expect(url).toBe('https://api.github.com/repos/acme/app/issues/42')
    expect(init.headers.Authorization).toBe('Bearer secret-token')
  })

  it('sends no credentials without a token and accepts an empty description', async () => {
    const { httpGet, service } = setup(() => Response.json({ ...ISSUE, body: null }))
    expect((await service.load('42')).description).toBe('')
    expect(httpGet.mock.calls[0]![1].headers).not.toHaveProperty('Authorization')
  })

  it('shortens a description that would not fit in a run', async () => {
    const { service } = setup(() => Response.json({ ...ISSUE, body: 'x'.repeat(LIMITS.analysis + 1) }))
    const { description } = await service.load('42')
    expect(description).toHaveLength(LIMITS.analysis)
    expect(description.endsWith('…[truncated]')).toBe(true)
  })

  it.each<[string, number, Record<string, string>, string | null, string]>([
    ['a bad token', 401, {}, 't', 'rejected the saved access token'],
    ['a rate limit', 403, { 'x-ratelimit-remaining': '0' }, null, 'request limit'],
    ['a secondary rate limit', 429, {}, 't', 'request limit'],
    ['single sign-on', 403, { 'x-github-sso': 'required' }, 't', 'single sign-on'],
    ['a missing permission', 403, {}, 't', 'may not read issues'],
    ['a private repository', 404, {}, null, 'If the repository is private'],
    ['an unknown ticket', 404, {}, 't', 'cannot see it'],
    ['a deleted ticket', 410, {}, 't', 'was deleted'],
    ['a server error', 502, {}, 't', 'HTTP 502']
  ])('explains %s', async (_name, status, headers, token, message) => {
    const { service } = setup(() => new Response('{}', { status, headers }), token)
    await expect(service.load('42')).rejects.toThrow(message)
  })

  it('explains network failures and unexpected answers', async () => {
    await expect(setup(() => Promise.reject(new Error('offline'))).service.load('42')).rejects.toThrow('Could not reach GitHub')
    await expect(setup(() => Response.json({ hello: 1 })).service.load('42')).rejects.toThrow('unexpected answer')
  })
})
