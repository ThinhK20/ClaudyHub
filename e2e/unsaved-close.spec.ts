import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

// Closing, quitting or restarting with unsaved document edits asks first. Each test uses its own app and profile.
let root: string
let app: ElectronApplication
let page: Page

/** Replaces the native prompt: counts how often it is shown and answers with the given button. */
async function answerPrompt(button: 'Keep editing' | 'Discard changes'): Promise<void> {
  await app.evaluate(({ dialog }, label) => {
    const state = globalThis as unknown as { prompts?: number }
    state.prompts ??= 0
    dialog.showMessageBoxSync = ((...args: unknown[]) => {
      state.prompts = (state.prompts ?? 0) + 1
      return (args.at(-1) as { buttons: string[] }).buttons.indexOf(label)
    }) as typeof dialog.showMessageBoxSync
  }, button)
}

const prompts = (): Promise<number> => app.evaluate(() => (globalThis as unknown as { prompts: number }).prompts)
const windows = (): Promise<number> => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)

// Deferred so that the call returns before the window or the app goes away.
const closeWindow = (): Promise<void> =>
  app.evaluate(({ BrowserWindow }) => void setTimeout(() => BrowserWindow.getAllWindows()[0]?.close(), 0))
const quit = (): Promise<void> => app.evaluate((electronModule) => void setTimeout(() => electronModule.app.quit(), 0))

async function edit(): Promise<void> {
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByLabel('Document content').click()
  await page.keyboard.type('Unsaved words ')
  await expect(page.getByText('Unsaved changes')).toBeVisible()
}

test.beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'qa-hub-close-'))
  const note = path.join(root, 'qa-repo', 'notes', 'scratch', 'Closing note.md')
  await mkdir(path.dirname(note), { recursive: true })
  await writeFile(note, '# Closing note\n\nBody text.\n')
  app = await electron.launch({
    args: ['.'],
    cwd: path.resolve(import.meta.dirname, '..'),
    env: { ...process.env, QA_HUB_USER_DATA: path.join(root, 'profile'), QA_HUB_AI_STUB: '1' }
  })
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [folder] })) as typeof dialog.showOpenDialog
  }, path.join(root, 'qa-repo'))
  await answerPrompt('Keep editing')
  page = await app.firstWindow()
  await page.getByRole('button', { name: 'Choose folder' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await page.getByRole('button', { name: 'Finish setup' }).click()
  await page.getByRole('button', { name: /^Search/ }).click()
  await page.getByPlaceholder('Search documents, runs and pages').fill('closing')
  await page.getByRole('option', { name: /Closing note/ }).click()
  await expect(page.getByText('Body text.')).toBeVisible()
})

test.afterEach(async () => {
  await answerPrompt('Discard changes').catch(() => undefined)
  await app.close().catch(() => undefined)
  await rm(root, { recursive: true, force: true })
})

test('closing with unsaved edits asks, and only discarding closes the window', async () => {
  await edit()
  await closeWindow()
  await expect.poll(prompts).toBe(1)
  expect(await windows()).toBe(1)
  await expect(page.getByLabel('Document content')).toContainText('Unsaved words')

  await answerPrompt('Discard changes')
  const closed = app.waitForEvent('close')
  await closeWindow()
  await closed
})

test('quitting with unsaved edits asks and can be cancelled', async () => {
  await edit()
  await quit()
  await expect.poll(prompts).toBe(1)
  expect(await windows()).toBe(1)
  await expect(page.getByLabel('Document content')).toContainText('Unsaved words')
})

test('closing without unsaved edits does not ask', async () => {
  // Still in the editor, but everything is saved.
  await edit()
  await page.keyboard.press('Control+S')
  await expect(page.getByText('No changes')).toBeVisible()
  // With "Keep editing" as the answer, any prompt would leave the window open.
  const closed = app.waitForEvent('close')
  await closeWindow()
  await closed
})
