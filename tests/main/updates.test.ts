import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UpdateState } from '@shared/domain'
import { createStubUpdateEngine } from '../../src/main/modules/updates/stub-engine'
import { createUpdateService, type UpdateEngine } from '../../src/main/modules/updates/update-service'

function setup(overrides: Partial<UpdateEngine> = {}) {
  const engine = {
    check: vi.fn(async (): Promise<string | null> => '1.2.0'),
    download: vi.fn(async (_onProgress: (percent: number) => void): Promise<void> => undefined),
    install: vi.fn(),
    ...overrides
  }
  const states: UpdateState[] = []
  return { engine, states, service: createUpdateService(engine, (state) => states.push(state)) }
}

describe('update service', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('is unsupported without an engine', async () => {
    const service = createUpdateService(null, () => undefined)
    expect(await service.check()).toEqual({ status: 'unsupported' })
    expect(await service.download()).toEqual({ status: 'unsupported' })
    expect(() => service.install()).toThrow('No update is ready')
  })

  it('reports when the installed version is the latest', async () => {
    const { service, states } = setup({ check: async () => null })
    await service.check()
    expect(states).toEqual([{ status: 'checking' }, { status: 'current' }])
  })

  it('goes from check to install, sending each whole percent once', async () => {
    const { service, engine, states } = setup({
      download: async (onProgress) => [0.4, 10.2, 10.9, 55, 100].forEach(onProgress)
    })
    await service.check()
    await service.download()
    expect(states).toEqual([
      { status: 'checking' },
      { status: 'available', version: '1.2.0' },
      { status: 'downloading', version: '1.2.0', percent: 0 },
      { status: 'downloading', version: '1.2.0', percent: 10 },
      { status: 'downloading', version: '1.2.0', percent: 55 },
      { status: 'downloading', version: '1.2.0', percent: 100 },
      { status: 'ready', version: '1.2.0' }
    ])
    service.install()
    expect(engine.install).toHaveBeenCalledOnce()
  })

  it('keeps a downloaded update when asked to check again', async () => {
    const { service, engine } = setup()
    await service.check()
    await service.download()
    expect(await service.check()).toEqual({ status: 'ready', version: '1.2.0' })
    expect(engine.check).toHaveBeenCalledOnce()
  })

  it('refuses to download or install before an update is found', async () => {
    const { service, engine } = setup()
    expect(await service.download()).toEqual({ status: 'idle' })
    expect(engine.download).not.toHaveBeenCalled()
    expect(() => service.install()).toThrow('No update is ready')
    expect(engine.install).not.toHaveBeenCalled()
  })

  it('recovers from a failed check', async () => {
    const check = vi.fn<UpdateEngine['check']>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('1.2.0')
    const { service } = setup({ check })
    expect(await service.check()).toMatchObject({ status: 'check-failed' })
    expect(await service.check()).toEqual({ status: 'available', version: '1.2.0' })
  })

  it('lets a failed download be retried', async () => {
    const download = vi.fn<UpdateEngine['download']>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined)
    const { service } = setup({ download })
    await service.check()
    expect(await service.download()).toMatchObject({ status: 'download-failed', version: '1.2.0' })
    expect(await service.download()).toEqual({ status: 'ready', version: '1.2.0' })
  })

  it('works end to end with the stub engine', async () => {
    const onInstall = vi.fn()
    const service = createUpdateService(createStubUpdateEngine(onInstall), () => undefined)
    await service.check()
    expect(await service.download()).toEqual({ status: 'ready', version: '99.0.0' })
    service.install()
    expect(onInstall).toHaveBeenCalledOnce()
  })
})
