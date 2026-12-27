import electronUpdater from 'electron-updater'
import type { UpdateEngine } from './modules/updates/update-service'

/** Updates the installed app from this repository's GitHub releases (`publish` in electron-builder.yml). */
export function createElectronUpdateEngine(): UpdateEngine {
  const { autoUpdater } = electronUpdater
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.disableWebInstaller = true
  // Failures also reject the calls below; without a listener the 'error' event would throw.
  autoUpdater.on('error', (error) => console.error('[updates]', error))

  return {
    async check() {
      const result = await autoUpdater.checkForUpdates()
      return result?.isUpdateAvailable ? result.updateInfo.version : null
    },
    async download(onProgress) {
      const listener = ({ percent }: { percent: number }): void => onProgress(percent)
      autoUpdater.on('download-progress', listener)
      try {
        await autoUpdater.downloadUpdate()
      } finally {
        autoUpdater.off('download-progress', listener)
      }
    },
    // Silent, into the folder chosen at first install, then start the app again.
    install: () => autoUpdater.quitAndInstall(true, true)
  }
}
