import { z } from 'zod'

const text = (len: number) =>
  z
    .string()
    .max(len)
    .refine((s) => !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s))
const required = (len: number) => text(len).refine((s) => !!s.trim())
const id = z.uuid()
const time = z.int().positive().max(8640000000000000)
const handle = z.string().regex(/^[a-zA-Z0-9._]{1,100}$/)
const width = z.enum(['58', '80'])
const prefs = z.strictObject({
  shop: required(80),
  host: z.union([handle, z.literal('')]),
  width,
  comment: z.boolean(),
})
export type Settings = z.infer<typeof prefs>
export const defaults: Settings = {
  shop: 'MineTrack PH',
  host: '',
  width: '58',
  comment: true,
}
const session = z.strictObject({
  id,
  start: time,
  end: time.nullable(),
  interrupted: z.boolean(),
  gap: z.boolean(),
  host: z
    .string()
    .regex(/^[a-z0-9._]{1,24}$/)
    .optional(),
  room: z
    .string()
    .regex(/^[1-9]\d{0,19}$/)
    .optional(),
  gaps: z.int().nonnegative(),
})
const fields = { item: text(50), amount: text(18) }
const sale = z.strictObject({
  item: required(50),
  cents: z.int().min(1).max(99999999999),
  paid: z.boolean(),
  cancelled: z.boolean(),
  saved: time,
})
const audit = z.strictObject({
  action: z.enum([
    'record',
    'edit',
    'cancel',
    'paid',
    'unpaid',
    'discard',
    'print-request',
    'print-sent',
    'print-failed',
  ]),
  at: time,
  reason: text(300),
  previous: sale.nullable(),
})
const decimalId = z
  .string()
  .regex(/^[1-9]\d{0,19}$/)
  .optional()
export const livePin = z.strictObject({
  room: decimalId,
  pinId: decimalId,
  chatId: decimalId,
  eventId: decimalId,
  authorId: decimalId,
  pinTime: decimalId,
  chatTime: decimalId,
  review: z.boolean(),
})
export type LivePin = z.infer<typeof livePin>
export const entry = z
  .strictObject({
    id,
    session: id,
    source: required(150),
    customer: text(100),
    live: livePin.optional(),
    operator: z.union([handle, z.literal('')]),
    comment: text(1000),
    at: time,
    draft: z.strictObject(fields),
    discarded: z.boolean(),
    sale: sale.nullable(),
    history: z.array(audit),
  })
  .refine((p) => !(p.sale && p.discarded) && (!!p.customer.trim() || p.live?.review === true))
export const snapshot = z
  .strictObject({
    format: z.literal('minetrack-android-1'),
    settings: prefs,
    sessions: z.array(session),
    pins: z.array(entry),
  })
  .refine((data) => {
    const ids = new Set(data.sessions.map((s) => s.id))
    return (
      ids.size === data.sessions.length &&
      data.sessions.filter((s) => !s.end).length <= 1 &&
      data.sessions.every((s) => !s.end || s.end >= s.start) &&
      new Set(data.pins.map((p) => p.id)).size === data.pins.length &&
      new Set(data.pins.map((p) => JSON.stringify([p.session, p.source]))).size === data.pins.length &&
      data.pins.every((p) => ids.has(p.session))
    )
  })
export type State = z.infer<typeof snapshot>
export type Pin = State['pins'][number]
export const buyerLabel = (p: Pin) =>
  p.customer
    ? (p.live ? '@' : '') + p.customer
    : p.live?.authorId
      ? 'Customer ID ' + p.live.authorId
      : 'Unidentified customer'
export type Session = State['sessions'][number]
export type Sale = NonNullable<Pin['sale']>
export type Draft = Pin['draft']
export const blank = (): State => ({
  format: 'minetrack-android-1',
  settings: defaults,
  sessions: [],
  pins: [],
})
export const filters = z.strictObject({
  query: text(150),
  customer: text(100),
  session: text(40),
  status: z.enum(['', 'Recorded', 'Cancelled']),
  payment: z.enum(['', 'Paid', 'Unpaid']),
})
export type Filters = z.infer<typeof filters>
export const clear: Filters = { query: '', customer: '', session: '', status: '', payment: '' }
export const command = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('manual'),
    customer: required(100),
    comment: text(1000),
    ...fields,
    confirmed: z.boolean(),
    paper: width,
  }),
  z.strictObject({ op: z.enum(['end', 'reset', 'backup', 'restore']) }),
  z.strictObject({ op: z.literal('settings'), value: prefs }),
  z.strictObject({ op: z.literal('draft'), id, ...fields }),
  z.strictObject({
    op: z.literal('record'),
    id,
    ...fields,
    confirmed: z.boolean(),
    reviewed: z.boolean().optional(),
    paper: width,
  }),
  z.strictObject({
    op: z.literal('edit'),
    id,
    ...fields,
    reason: required(300),
    confirmed: z.boolean(),
  }),
  z.strictObject({ op: z.literal('cancel'), id, reason: required(300) }),
  z.strictObject({ op: z.literal('payment'), id, paid: z.boolean() }),
  z.strictObject({ op: z.literal('discard'), id }),
  z.strictObject({ op: z.literal('print'), id, width }),
  z.strictObject({ op: z.literal('export'), filters }),
])
export type Command = z.infer<typeof command>
export type Reply = {
  state?: State
  message?: string
  error?: string
  duplicate?: boolean
  recorded?: string
}
declare global {
  interface Window {
    Phone: {
      trialStatus?: () => string
      load(): string
      commit(json: string): boolean
      saved(): boolean
      setup(): void
      removeKey(): boolean
      start(host: string): boolean
      stop(): void
      document(kind: string, data: string): void
      printerSettings?: () => void
      printTicket?: (html: string, text: string, width: number) => void
      printSlip(html: string, width: number): void
    }
    fromPhone: (kind: string, value: string) => void
    backPressed: () => boolean
  }
}
export class UserError extends Error {}
export function parseSale(item: string, amount: string) {
  item = item.trim()
  if (!item || /[\r\n\t]/.test(item)) throw new UserError('Enter an item number on one line.')
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(amount.trim()))
    throw new UserError('Enter a PHP amount with up to two decimal places.')
  const [whole, fraction = ''] = amount.trim().split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (cents < 1) throw new UserError('Amount must be greater than zero.')
  return { item, cents }
}
export const php = (cents: number) =>
  '₱' + (cents / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const ph = { timeZone: 'Asia/Manila' }
const dateFormat = new Intl.DateTimeFormat('en-PH', {
  ...ph,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat('en-PH', {
  ...ph,
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
})
export const day = (at: number) => dateFormat.format(at)
export const clock = (at: number) => timeFormat.format(at)
export const stamp = (at: number) => day(at) + ' · ' + clock(at)
export type Recorded = Pin & { sale: Sale }
export function filtered(pins: Pin[], f: Filters): Recorded[] {
  const search = f.query.toLowerCase().trim()
  return pins
    .filter(
      (p): p is Recorded =>
        !!p.sale &&
        (!f.customer || p.customer.toLowerCase() === f.customer) &&
        (!f.session || p.session === f.session) &&
        (!f.status || p.sale.cancelled === (f.status === 'Cancelled')) &&
        (!f.payment || (p.sale.paid ? 'Paid' : 'Unpaid') === f.payment) &&
        (!search ||
          [p.customer, p.comment, p.sale.item, stamp(p.at), (p.sale.cents / 100).toFixed(2)]
            .join(' ')
            .toLowerCase()
            .includes(search)),
    )
    .reverse()
}
export function total(rows: Recorded[]) {
  return rows.reduce((sum, p) => sum + (p.sale.cancelled ? 0 : p.sale.cents), 0)
}
