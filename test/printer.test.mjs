import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Workspace } from '../src/workspace.ts'
test('claim printing routes saved content once to native ticket bridge and preserves sale on print failure', () => {
  const jobs = []
  const phone = { load: () => '{}', commit: () => true, printTicket: (...args) => jobs.push(args) }
  const db = new Workspace(phone)
  const r = db.run({
    op: 'manual',
    customer: 'Alice',
    comment: 'Claim',
    item: '0023',
    amount: '12.50',
    paper: '58',
    confirmed: false,
  })
  db.run({ op: 'print', id: r.recorded, width: '58' })
  assert.equal(jobs.length, 1)
  assert.match(jobs[0][1], /Alice\nItem 0023\n₱12.50\nClaim/)
  assert.match(jobs[0][0], /0023/)
  phone.printTicket = () => {
    throw Error('failed')
  }
  assert.throws(() => db.run({ op: 'print', id: r.recorded, width: '58' }))
  assert.equal(db.state.pins.length, 1)
  assert.equal(db.state.pins[0].sale.cents, 1250)
})
