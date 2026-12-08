// Opt-in live desktop check. Requires DEVSHELL_CDP_URL and the local Sage app.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const root = join(import.meta.dirname, '..')
const local = join(root, 'DevShell', 'ui', 'dev-ui-react', 'node_modules', 'playwright-core')
const { chromium } = require(existsSync(local) ? local : join(homedir(), '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node', 'node_modules', 'playwright'))
const browser = await chromium.connectOverCDP(process.env.DEVSHELL_CDP_URL)
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(item => item.url().includes('app.local'))
  assert.ok(page, 'Sage app page is required')
  page.setDefaultTimeout(30000)
  await page.locator('#workspace-profile-select').selectOption('sage-default')
  await page.getByRole('button', { name: 'SageMath', exact: true }).first().click()
  await page.getByRole('button', { name: 'Tests', exact: true }).first().click()
  const panel = page.getByRole('region', { name: 'SageMath WSL checks' })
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
  const waitForRun = async (recipe, previous) => {
    for (let attempt = 0; attempt < 360; attempt++) {
      const current = (await bridge('status')).find(item => item.recipeId === recipe)
      if (current?.jobId !== previous && current?.state !== 'running') return current
      await new Promise(resolve => setTimeout(resolve, 500))
    }
    throw new Error(`${recipe} did not finish in 180 seconds`)
  }
  const previousSurface = (await bridge('status')).find(item => item.recipeId === 'sage.surface.v1')?.jobId
  await panel.getByRole('textbox', { name: 'Sage command', exact: true }).fill('surface paraboloid')
  await panel.getByRole('button', { name: 'Run command' }).click()
  const run = await waitForRun('sage.surface.v1', previousSurface)
  assert.equal(run?.state, 'succeeded')
  assert.equal(run.result.result.vertices.length, 81)
  assert.equal(run.result.result.triangles.length, 128)
  const manifest = JSON.parse(readFileSync(join(run.outputDirectory, 'output-manifest.v1.json'), 'utf8'))
  assert.equal(manifest.artifacts.find(item => item.viewType === 'geometry-3d')?.itemCount, 81)
  const saved = await bridge('history-result', { jobId: run.jobId })
  assert.equal(saved.outputVerification.state, 'current', JSON.stringify(saved.outputVerification))
  const previousExact = (await bridge('status')).find(item => item.recipeId === 'sage.exact.v1')?.jobId
  await panel.getByRole('textbox', { name: 'Sage command', exact: true }).fill('factor x^2 - 1')
  await panel.getByRole('button', { name: 'Run command' }).click()
  const exact = await waitForRun('sage.exact.v1', previousExact)
  assert.equal(exact?.state, 'succeeded')
  const exactManifest = JSON.parse(readFileSync(join(exact.outputDirectory, 'output-manifest.v1.json'), 'utf8'))
  assert.deepEqual(exactManifest.artifacts.map(item => item.viewType), ['typed-result', 'table', 'plot-2d'])
  const exactSaved = await bridge('history-result', { jobId: exact.jobId })
  assert.equal(exactSaved.outputVerification.state, 'current', JSON.stringify(exactSaved.outputVerification))
  console.log(`PASS: surface ${run.jobId} and exact ${exact.jobId} prompt, artifacts, and cold History verification`)
} finally {
  await browser.close()
}
