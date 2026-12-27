import { execFileSync } from 'node:child_process'
import { createReadStream, existsSync, readdirSync, statSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { _electron as electron } from '@playwright/test'

http.createServer((req, res) => {
  const file = path.join('dist-0.2.0', path.basename(new URL(req.url, 'http://x').pathname))
  console.log('feed', req.method, req.url, req.headers.range ?? '')
  if (!existsSync(file)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-length': statSync(file).size })
  createReadStream(file).pipe(res)
}).listen(8123, '127.0.0.1')

const ps = (cmd) => execFileSync('powershell', ['-NoProfile', '-Command', cmd], { encoding: 'utf8' }).trim()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

execFileSync(path.resolve('dist-0.1.0/qa-hub-0.1.0-setup.exe'), ['/S'], { stdio: 'inherit' })
const programs = path.join(process.env.LOCALAPPDATA, 'Programs')
console.log(readdirSync(programs))
const exe = readdirSync(programs).map((d) => path.join(programs, d, 'qa-hub.exe')).find(existsSync)
const version = () => { try { return ps(`(Get-Item '${exe}').VersionInfo.ProductVersion`) } catch { return 'missing' } }
console.log('installed', exe, version())

const app = await electron.launch({ executablePath: exe })
app.process().stdout.on('data', (d) => console.log('app', String(d)))
app.process().stderr.on('data', (d) => console.log('app', String(d)))
const page = await app.firstWindow()
const banner = page.getByRole('status', { name: 'App update' })
await banner.getByRole('button', { name: 'Download update' }).click({ timeout: 60000 })
await banner.getByRole('button', { name: 'Restart to update' }).click({ timeout: 180000 })
console.log(await banner.textContent())
// A window that refuses to close must cancel the restart without starting the installer.
await page.evaluate(`window.onbeforeunload = () => false`)
await page.getByRole('button', { name: 'Restart now' }).click()
await sleep(15000)
if (!version().startsWith('0.1.0') || app.process().exitCode !== null) throw new Error('Blocked quit still installed')
if (ps("(Get-Process | Where-Object { $_.Path -like '*qa-hub-updater*' } | Measure-Object).Count") !== '0') throw new Error('Installer is running')
console.log('BLOCKED QUIT OK')
await page.evaluate(`window.onbeforeunload = null`)
await banner.getByRole('button', { name: 'Restart to update' }).click()
await page.getByRole('button', { name: 'Restart now' }).click()
for (let i = 0; i < 60; i++) {
  await sleep(3000)
  const v = version()
  const running = ps("(Get-Process qa-hub -ErrorAction SilentlyContinue | Measure-Object).Count")
  console.log(v, 'running', running)
  if (v.startsWith('0.2.0') && Number(running) > 0) {
    await sleep(5000)
    console.log('still running', ps("(Get-Process qa-hub | Measure-Object).Count"))
    console.log('UPDATED')
    process.exit(0)
  }
}
process.exit(1)
