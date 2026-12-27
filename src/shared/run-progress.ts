import type { TestCase } from './domain'

/** The next case without a result: first after the given case, then from the top. Undefined once every case is recorded. */
export function nextOpenCase<T extends Pick<TestCase, 'id' | 'execution'>>(cases: readonly T[], afterId: string): T | undefined {
  const index = cases.findIndex((item) => item.id === afterId)
  const isOpen = (item: T): boolean => item.execution === 'not-run'
  return cases.slice(index + 1).find(isOpen) ?? cases.find(isOpen)
}
