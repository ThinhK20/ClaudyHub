import type { UpdateEngine } from './update-service'

/** Offers a made-up version and downloads nothing (end-to-end tests). */
export function createStubUpdateEngine(onInstall: () => void): UpdateEngine {
  return {
    check: () => Promise.resolve('99.0.0'),
    download: (onProgress) => {
      onProgress(50)
      return Promise.resolve()
    },
    install: onInstall
  }
}
