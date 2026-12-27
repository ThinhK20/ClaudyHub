import { BrowserWindow, app } from 'electron'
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
    install: () => quitThen(() => autoUpdater.quitAndInstall(true, true))
  }
}

/**
 * Runs `action` once every window has agreed to close. quitAndInstall alone starts the installer before it asks the
 * windows, too late for one that wants to stay open.
 */
function quitThen(action: () => void): void {
  const windows = BrowserWindow.getAllWindows()
  const stop = (): void => {
    app.off('will-quit', run)
    for (const window of windows) {
      if (!window.isDestroyed()) window.webContents.off('will-prevent-unload', onPreventUnload)
    }
  }
  const run = (): void => {
    stop()
    action()
  }
  // Another listener may let the window close anyway by preventing this event; otherwise the quit is off.
  const onPreventUnload = (event: Electron.Event): void => {
    if (!event.defaultPrevented) stop()
  }
  app.on('will-quit', run)
  for (const window of windows) window.webContents.on('will-prevent-unload', onPreventUnload)
  app.quit()
}
