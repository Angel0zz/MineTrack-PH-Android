import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  page.setDefaultTimeout(4800)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('dialog', (d) => d.accept())
  await page.route('**/*', (r) => {
    const name = r.request().url().split('/').at(-1)
    if (!['index.html', 'app.js', 'app.css'].includes(name)) return r.abort()
    return r.fulfill({
      body: readFileSync('build/assets/' + name),
      contentType: name.endsWith('js')
        ? 'application/javascript'
        : name.endsWith('css')
          ? 'text/css'
          : 'text/html',
    })
  })
  await page.addInitScript(() => {
    localStorage.trialFirst ||= String(Date.now())
    window.Phone = {
      trialStatus: () =>
        JSON.stringify({
          expired: localStorage.trialExpired === 'yes',
          endsAt: Number(localStorage.trialFirst) + 48 * 60 * 60 * 1000,
        }),
      saved: () => !!localStorage.testHasKey,
      setup() {
        localStorage.testHasKey = 'simulated'
        window.fromPhone('notice', 'Key saved on this device.')
      },
      removeKey() {
        delete localStorage.testHasKey
        return true
      },
      load: () => localStorage.records || '{}',
      commit(json) {
        const d = JSON.parse(json),
          s = d.replace ? {} : JSON.parse(this.load())
        for (const kind of ['pins', 'sessions'])
          s[kind] = [
            ...new Map([...(s[kind] || []), ...(d[kind] || [])].map((r) => [r.id, r])).values(),
          ]
        if (d.settings) s.settings = d.settings
        localStorage.records = JSON.stringify(s)
        return true
      },
      document(kind, text) {
        if (kind === 'restore') window.fromPhone('restore', window.json)
        else window[kind] = text
      },
      printSlip(html) {
        window.slip = html
      },
      start: (host) => host === 'testhost',
      stop() {},
    }
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const field = (name) => page.locator('dialog').getByLabel(name, { exact: true })
  const snap = async (name) => {
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('dialog')].every((d) => d.scrollWidth <= d.clientWidth + 1),
      ),
      name + ' overflow',
    )
    await page.screenshot({ path: 'build/' + name + '.png' })
  }
  await page.goto('https://minetrack.invalid/index.html')
  await page.getByText('Manual input', { exact: true }).waitFor()
  assert.equal(await page.getByText(/demo|simulat/i).count(), 0)
  await snap('phone')
  await click('Start LIVE')
  await click('Open settings')
  await click('Close')
  await click('Manual input')
  await field('Customer').fill('Mika')
  await field('Item number').fill('0023')
  await field('Amount (PHP)').fill('180.50')
  await snap('manual')
  await click('Save sale')
  await page.locator('details').getByText('Mika').waitFor()
  await page.reload()
  await page.locator('summary').first().click()
  await click('Mark paid')
  await click('Edit')
  await field('Amount (PHP)').fill('200')
  await field('Reason for correction').fill('Adjusted')
  await click('Save changes')
  await click('Reprint')
  assert.ok((await page.evaluate(() => window.slip)).includes('0023'))
  await click('Export CSV')
  assert.match(await page.evaluate(() => window.csv), /200.00/)
  await page.evaluate(() => {
    window.Phone.printerSettings = () => {
      window.printerOpened = true
    }
  })
  await click('Settings')
  await click('Printer Settings')
  assert.ok(await page.evaluate(() => window.printerOpened))
  await click('Back up')
  await click('Add Euler key')
  await page.getByText('Replace key').waitFor()
  await click('Close')
  await click('Start LIVE')
  await field('LIVE host').fill('@testhost')
  await page.getByRole('checkbox').check()
  await click('Connect LIVE')
  const pin = (id, customer) =>
    page.evaluate(
      ([pinId, uniqueId]) =>
        window.fromPhone(
          'frame',
          JSON.stringify({
            messages: [
              {
                type: 'WebcastRoomPinMessage',
                data: {
                  action: 1,
                  pinId,
                  chatMessage: { comment: 'Mine no. ' + pinId, user: { uniqueId } },
                  operator: { uniqueId: 'staff' },
                },
              },
            ],
          }),
        ),
      [id, customer],
    )
  await pin('101', 'rhea')
  await field('Item number').fill('0101')
  await pin('102', 'may')
  await pin('102', 'may')
  assert.equal(await field('Item number').inputValue(), '0101')
  await field('Amount (PHP)').fill('350')
  await click('Save only')
  await page.locator('dialog').getByText('@may', { exact: true }).waitFor()
  await click('Later')
  await page.locator('summary').last().click()
  await snap('active')
  for (const [w, h] of [
    [320, 700],
    [600, 960],
    [800, 1280],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    await snap('view-' + w)
  }
  await click('Manual input')
  await field('Customer').fill('Grace')
  await pin('103', 'alex')
  assert.equal(await field('Customer').inputValue(), 'Grace')
  await field('Item number').fill('0402')
  await field('Amount (PHP)').fill('420')
  await click('Save & Print')
  await page.evaluate(() => window.fromPhone('closed', '4404'))
  await click('Reconnect')
  await pin('102', 'may')
  assert.equal(await page.locator('.card').count(), 2)
  await click('End LIVE')
  await click('Settings')
  await click('Restore')
  await page.locator('summary').getByText('Mika').waitFor()
  assert.equal(await page.locator('summary').count(), 1)
  await page.evaluate(() => {
    localStorage.trialExpired = 'yes'
    window.fromPhone('trial', 'Trial expired.')
  })
  await page.getByText(/Trial expired. Contact the provider/).waitFor()
  assert.ok(await page.getByRole('button', { name: 'Manual input', exact: true }).isDisabled())
  assert.ok(await page.getByRole('button', { name: 'Start LIVE', exact: true }).isDisabled())
  await click('Export CSV')
  assert.match(await page.evaluate(() => window.csv), /Mika/)
  await page.reload()
  await page.getByText(/Trial expired. Contact the provider/).waitFor()
  await page.locator('summary').getByText('Mika').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'PASS 320–1280 px, offline manual, restart, edits, payments, slip, CSV, simulated key and pin queue, duplicate, reconnect, backup and restore',
  )
} finally {
  await browser.close()
}
