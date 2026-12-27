import { describe, expect, it } from 'vitest'
import type { Execution } from '../../src/shared/domain'
import { nextOpenCase } from '../../src/shared/run-progress'

const cases = (...executions: Execution[]): { id: string; execution: Execution }[] =>
  executions.map((execution, index) => ({ id: `case-${index + 1}`, execution }))

describe('nextOpenCase', () => {
  it('returns nothing once every case has a result', () => {
    expect(nextOpenCase(cases('passed'), 'case-1')).toBeUndefined()
    expect(nextOpenCase(cases('passed', 'failed', 'blocked'), 'case-3')).toBeUndefined()
  })

  it('moves to the next open case, skipping recorded ones', () => {
    expect(nextOpenCase(cases('not-run', 'passed', 'failed', 'not-run'), 'case-2')?.id).toBe('case-4')
  })

  it('wraps around to an earlier open case', () => {
    expect(nextOpenCase(cases('passed', 'not-run', 'passed'), 'case-3')?.id).toBe('case-2')
  })
})
