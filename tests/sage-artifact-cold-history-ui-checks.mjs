// Opt-in cold History check after restarting the Sage desktop app.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const local = join(import.meta.dirname, '..', 'DevShell', 'ui', 'dev-ui-react', 'node_modules', 'playwright-core')
const { chromium } = require(existsSync(local) ? local : join(homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node', 'node_modules', 'playwright'))
const ids = process.argv.slice(2)
assert.equal(ids.length, 2, 'Pass one surface and one exact run ID.')
const browser = await chromium.connectOverCDP(process.env.DEVSHELL_CDP_URL)
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(item => item.url().includes('app.local'))
  assert.ok(page)
  await page.locator('#workspace-profile-select').selectOption('sage-default')
  const bridge = (action, fields = {}) => page.evaluate(({ action, fields }) => new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID()
    const timer = setTimeout(() => reject(new Error(`${action} timed out`)), 90000)
    const receive = event => {
      const message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data
      if (message.type !== 'scientific.runtime.result' || message.requestId !== requestId) return
      clearTimeout(timer)
      window.chrome.webview.removeEventListener('message', receive)
      if (message.error) reject(new Error(message.error))
      else resolve(message.data)
    }
    window.chrome.webview.addEventListener('message', receive)
    window.chrome.webview.postMessage({ type: 'scientific.runtime', profileId: 'sage-default', runtimeId: 'sage-wsl', requestId, action, ...fields })
  }), { action, fields })
  assert.deepEqual(await bridge('status'), [], 'Cold app should have no active managed jobs.')
  for (const id of ids) {
    const saved = await bridge('history-result', { jobId: id })
    assert.equal(saved.outputVerification.state, 'current', JSON.stringify(saved.outputVerification))
    assert.ok(saved.outputVerification.manifestSha256)
  }
  const history = await bridge('history')
  const index = history.findIndex(item => item.jobId === ids[0])
  assert.ok(index >= 0, 'Surface run should be listed in History.')
  await page.getByRole('button', { name: 'History', exact: true }).first().click()
  const rows = page.locator('.scientific-history > table tbody tr')
  if (await rows.count() <= index) {
    const refresh = page.getByRole('button', { name: /Load history|Refresh history/ }).first()
    await refresh.waitFor({ state: 'visible' })
    await refresh.click({ timeout: 90000 })
  }
  await rows.nth(index).getByRole('button', { name: 'Result' }).click()
  await page.getByRole('region', { name: 'Sage 3D surface board' }).waitFor({ timeout: 30000 })
  assert.match(await page.getByRole('region', { name: 'Saved Sage result' }).innerText(), /Output artifacts: current/)
  if (process.env.SAGE_SCREENSHOT_PATH)
    await page.getByRole('region', { name: 'Sage 3D surface board' }).screenshot({ path: process.env.SAGE_SCREENSHOT_PATH })
  console.log(`PASS: restarted Sage app cold-verified surface ${ids[0]} and exact ${ids[1]}`)
} finally {
  await browser.close()
}
