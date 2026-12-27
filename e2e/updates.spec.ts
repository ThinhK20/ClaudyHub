import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

// Drives the update notice against a stub engine that offers version 99.0.0 and only quits on install.
let root: string
let app: ElectronApplication
let page: Page

test.beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'qa-hub-updates-'))
  const workspace = path.join(root, 'qa-repo')
  await mkdir(path.join(workspace, 'qa'), { recursive: true })
  app = await electron.launch({
    args: ['.'],
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, QA_HUB_USER_DATA: path.join(root, 'profile'), QA_HUB_AI_STUB: '1', QA_HUB_UPDATE_STUB: '1' }
  })
  page = await app.firstWindow()
  await page.evaluate(`window.qaHub.invoke('workspaces:add', ${JSON.stringify({ path: workspace })})`)
  await page.reload()
})

test.afterAll(async () => {
  await app.close().catch(() => undefined)
  await rm(root, { recursive: true, force: true })
})

test('an update found at launch is downloaded and installed from inside the app', async () => {
  const banner = page.getByRole('status', { name: 'App update' })
  await expect(banner).toContainText('QA Hub 99.0.0 is available.')

  // Hiding the notice leaves the update reachable from Settings.
  await banner.getByRole('button', { name: 'Hide update notice' }).click()
  await expect(banner).toBeHidden()
  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByText('QA Hub 99.0.0 is available.')).toBeVisible()
  await page.getByRole('button', { name: 'Download update' }).click()

  await expect(banner).toContainText('QA Hub 99.0.0 is ready.')
  await banner.getByRole('button', { name: 'Restart to update' }).click()
  const closed = app.waitForEvent('close')
  await page.getByRole('button', { name: 'Restart now' }).click()
  await closed
})
