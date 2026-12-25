import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Workspace } from '../src/workspace.ts'
import { snapshot, clear } from '../src/model.ts'
import { decodeFrame, pinnedComment } from '../src/live.ts'

function fixture(t) {
  let calls = 0,
    file = '',
    print = ''
  const phone = {
    load: () => '{}',
    commit: () => true,
    saved: () => true,
    start: () => {
      calls++
      return true
    },
    stop: () => {},
    document: (_, data) => (file = data),
    printSlip: (html) => (print = html),
  }
  const db = new Workspace(phone)
  t.after(() => clearTimeout(db.timer))
  return { db, phone, calls: () => calls, file: () => file, print: () => print }
}
const manual = {
  op: 'manual',
  customer: '@ana',
  comment: '<b>Hi</b>',
  item: '0023',
  amount: '134.50',
  paper: '58',
  confirmed: false,
}
const pin = (pinId = '34', author = 'author', action = 1) => ({
  type: 'WebcastRoomPinMessage',
  data: {
    common: { roomId: '11' },
    action,
    pinId,
    operator: { uniqueId: 'staff' },
    chatMessage: { comment: 'Mine 💕', user: { uniqueId: author } },
  },
})
const payload = (...messages) => JSON.stringify({ messages })
test('manual input offline, no comment required, safe decimal and rollback', (t) => {
  const { db, phone, calls } = fixture(t)
  phone.saved = () => false
  db.run({ ...manual, comment: '' })
  assert.equal(db.state.pins[0].sale.item, '0023')
  assert.equal(db.state.pins[0].sale.cents, 13450)
  assert.equal(calls(), 0)
  for (const invalid of [{ amount: '4.567' }, { amount: '0' }, { customer: ' ' }, { item: '' }]) {
    assert.throws(() => db.run({ ...manual, ...invalid }))
  }
  assert.ok(db.run(manual).duplicate)
  phone.commit = () => false
  assert.throws(() => db.run({ ...manual, confirmed: true }), /Storage/)
  assert.equal(db.state.pins.length, 1)
})
test('audit history, payment, correction, cancellation and duplicate confirmation', (t) => {
  const { db } = fixture(t)
  const { recorded: id } = db.run(manual)
  db.run({ ...manual, confirmed: true })
  db.run({ op: 'payment', id, paid: true })
  db.run({ op: 'edit', id, amount: '88', item: '01', confirmed: true, reason: 'Corrected' })
  db.run({ op: 'cancel', id, reason: 'Returned' })
  assert.deepEqual(
    db.state.pins[0].history.map((e) => e.action),
    ['record', 'paid', 'edit', 'cancel'],
  )
  assert.equal(db.state.pins[0].sale.paid, true)
  assert.throws(() => db.run({ op: 'payment', id, paid: false }))
  snapshot.parse(db.state)
})
test('safe CSV, escaped print slip and Android backup without any key', (t) => {
  const { db, file, print } = fixture(t)
  const { recorded: id } = db.run(manual)
  db.run({ op: 'print', id, width: '80' })
  assert.match(print(), /width:80mm/)
  assert.match(print(), /&lt;b&gt;/)
  db.run({ op: 'export', filters: clear })
  assert.match(file(), /'@ana/)
  db.run({ op: 'backup' })
  assert.equal(snapshot.parse(JSON.parse(file())).pins.length, 1)
  assert.doesNotMatch(file(), /apiKey|credentials/)
  assert.throws(() => db.restore('{"unexpected":true}'))
})
test('host-only pin queue ignores chat, gift, replay, unpin and preserves drafts and manual sales', (t) => {
  const { db } = fixture(t)
  assert.throws(() => db.connect('host', false))
  db.connect('@Host', true)
  db.receive(
    'frame',
    payload(
      pin(),
      pin(),
      pin('35', 'other', 2),
      { ...pin('36'), type: 'WebcastChatMessage' },
      { type: 'roomPin', data: { giftMessage: {} } },
    ),
  )
  const p = db.state.pins[0]
  assert.equal(db.state.pins.length, 1)
  assert.equal(p.customer, 'author')
  assert.equal(p.operator, 'staff')
  assert.equal(p.comment, 'Mine 💕')
  db.run({ op: 'draft', id: p.id, item: '009', amount: '8' })
  db.run(manual)
  db.receive('frame', payload(pin('37', 'second')))
  assert.equal(db.state.pins[0].draft.item, '009')
  assert.equal(db.state.pins[1].session, p.session)
  assert.equal(db.state.pins.length, 3)
  db.receive('closed', '4404')
  assert.match(db.status, /4404/)
  db.connect('host', true)
  db.receive('frame', payload(pin()))
  assert.equal(db.state.pins.length, 3)
  db.run({ op: 'end' })
  db.receive('frame', payload(pin('900')))
  assert.equal(db.state.pins.length, 3)
})
test('64-bit identifiers and missing author review', (t) => {
  const { db } = fixture(t)
  const raw = payload(pin('123', '')).replace('"123"', '9123456789123456789')
  const p = pinnedComment(decodeFrame(raw)[0].data)
  assert.equal(p.live.pinId, '9123456789123456789')
  assert.equal(p.customer, '')
  db.connect('host', true)
  db.receive('frame', raw)
  const record = {
    op: 'record',
    id: db.state.pins[0].id,
    item: '002',
    amount: '15',
    paper: '80',
    confirmed: false,
  }
  assert.throws(() => db.run(record), /Verify/)
  db.run({ ...record, reviewed: true })
  assert.throws(() => db.run({ ...record, reviewed: true }))
})
test('interrupted session on restart, changed room and rate limit', (t) => {
  const { db, phone } = fixture(t)
  db.connect('host', true)
  db.receive('frame', payload(pin()))
  phone.load = () => JSON.stringify(db.state)
  const recovered = new Workspace(phone)
  assert.ok(recovered.state.sessions[0].interrupted)
  assert.equal(recovered.state.pins.length, 1)
  const next = pin('888')
  next.data.common.roomId = '99'
  db.receive('frame', payload(next))
  assert.equal(db.phase, 'gap')
  db.connect('host', true)
  db.receive('closed', '4429')
  assert.throws(() => db.connect('host', true), /minute/)
})
