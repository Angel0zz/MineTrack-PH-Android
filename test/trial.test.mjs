import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Workspace } from '../src/workspace.ts'
import { clear } from '../src/model.ts'
test('expiry blocks manual sales, pending claims and LIVE; records and exports survive reset and restore clocks', () => {
  let expired = false,
    stopped = 0,
    exported = '',
    commits = []
  const phone = {
    load: () => '{}',
    commit: (s) => {
      commits.push(s)
      return true
    },
    trialStatus: () => JSON.stringify({ expired, endsAt: 10000 }),
    saved: () => true,
    start: () => true,
    stop: () => stopped++,
    document: (_, text) => (exported = text),
  }
  const db = new Workspace(phone)
  const record = db.run({
    op: 'manual',
    customer: 'Buyer',
    comment: 'Ticket',
    item: '002',
    amount: '50',
    paper: '58',
    confirmed: false,
  })
  db.connect('host', true)
  db.receive(
    'frame',
    JSON.stringify({
      messages: [
        {
          type: 'roomPin',
          data: {
            pinId: '321',
            action: 1,
            chatMessage: { comment: 'mine', user: { uniqueId: 'someone' } },
          },
        },
      ],
    }),
  )
  const pending = db.state.pins.find((p) => !p.sale)
  expired = true
  assert.ok(db.enforceTrial())
  assert.equal(db.active, undefined)
  assert.ok(stopped)
  for (const req of [
    {
      op: 'manual',
      customer: 'Buyer',
      comment: '',
      item: '003',
      amount: '4',
      paper: '58',
      confirmed: false,
    },
    { op: 'record', id: pending.id, item: '003', amount: '4', paper: '58', confirmed: false },
  ]) {
    assert.throws(() => db.run(req), /Trial expired/)
  }
  assert.throws(() => db.connect('host', true), /Trial expired/)
  db.receive('frame', '{}')
  assert.equal(db.state.pins.length, 2)
  db.run({ op: 'export', filters: clear })
  assert.match(exported, /Buyer/)
  db.run({ op: 'backup' })
  assert.match(exported, /002/)
  assert.equal(db.state.pins.find((p) => p.id === record.recorded).sale.cents, 5000)
  assert.equal(db.trial.expired, true)
})
test('invalid trial status fails closed', () => {
  const db = new Workspace({ load: () => '{}', commit: () => true, trialStatus: () => '{bad' })
  assert.equal(db.trial.expired, true)
})
