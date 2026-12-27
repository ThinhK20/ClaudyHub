import type { UpdateState } from '@shared/domain'
import { UserError } from '../../errors'

/** The part of electron-updater the app relies on, so tests can run without Electron. */
export interface UpdateEngine {
  /** Resolves the newer version, or null when the installed one is the latest. */
  check(): Promise<string | null>
  /** Downloads the version found by the last check, reporting 0–100. */
  download(onProgress: (percent: number) => void): Promise<void>
  /** Quits the app, installs the downloaded version and starts it again. */
  install(): void
}

export interface UpdateService {
  get(): UpdateState
  check(): Promise<UpdateState>
  download(): Promise<UpdateState>
  install(): void
}

const CHECK_FAILED = 'Could not check GitHub for updates. Try again later.'
const DOWNLOAD_FAILED = 'The update could not be downloaded. Check your connection and try again.'

/** Tracks one update from check to install. Without an engine (development, other platforms) updates are unsupported. */
export function createUpdateService(engine: UpdateEngine | null, onChange: (state: UpdateState) => void): UpdateService {
  let state: UpdateState = engine ? { status: 'idle' } : { status: 'unsupported' }

  function set(next: UpdateState): UpdateState {
    state = next
    onChange(next)
    return next
  }

  return {
    get: () => state,

    async check() {
      // A download in progress or a finished one must not be replaced by a new check.
      if (!engine || state.status === 'checking' || state.status === 'downloading' || state.status === 'ready') return state
      set({ status: 'checking' })
      try {
        const version = await engine.check()
        return set(version ? { status: 'available', version } : { status: 'current' })
      } catch (error) {
        console.error('[updates] check failed', error)
        return set({ status: 'check-failed', message: CHECK_FAILED })
      }
    },

    async download() {
      if (!engine || (state.status !== 'available' && state.status !== 'download-failed')) return state
      const { version } = state
      set({ status: 'downloading', version, percent: 0 })
      let shown = 0
      try {
        await engine.download((percent) => {
          const whole = Math.min(100, Math.floor(percent))
          if (whole <= shown || state.status !== 'downloading') return
          shown = whole
          set({ status: 'downloading', version, percent: whole })
        })
        return set({ status: 'ready', version })
      } catch (error) {
        console.error('[updates] download failed', error)
        return set({ status: 'download-failed', version, message: DOWNLOAD_FAILED })
      }
    },

    install() {
      if (!engine || state.status !== 'ready') throw new UserError('No update is ready to install')
      engine.install()
    }
  }
}
