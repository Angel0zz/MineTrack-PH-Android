import {
  buyerLabel,
  php,
  stamp,
  blank,
  snapshot,
  day,
  parseSale,
  command,
  entry,
  UserError,
  filtered,
  type Command,
  type State,
  type Session,
  type Pin,
  type Reply,
} from './model.ts'
import { closed, decodeFrame, pinnedComment, unpack, uuid } from './live.ts'
import { csv, receipt } from './output.ts'
type Phone = Window['Phone']
type Delta = { settings?: State['settings']; sessions?: Session[]; pins?: Pin[]; replace?: boolean }

function fail(message: string): never {
  throw new UserError(message)
}
function complete(s: Session): Session {
  return s.end ? s : { ...s, interrupted: true, gap: false, end: Math.max(Date.now(), s.start) }
}
const normalized = (s: string) => s.trim().replace(/^@/, '').toLowerCase()
function merge<T extends { id: string }>(current: T[], incoming?: T[]) {
  if (!incoming?.length) return current
  const map = new Map(current.map((p) => [p.id, p]))
  for (const p of incoming) map.set(p.id, p)
  return Array.from(map.values())
}

export class Workspace {
  phone: Phone
  state: State
  status = ''
  phase: 'idle' | 'waiting' | 'connected' | 'gap' = 'idle'
  cooldown = 0
  timer?: ReturnType<typeof setTimeout>
  changed: (pin?: Pin) => void = () => {}
  constructor(phone: Phone) {
    this.phone = phone
    const raw = JSON.parse(phone.load())
    this.state = snapshot.parse({ ...blank(), ...raw })
    const open = this.active
    if (open) this.save({ sessions: [complete(open)] })
  }
  get trial() {
    try {
      return JSON.parse(this.phone.trialStatus?.() ?? '{"expired":false,"endsAt":0}') as {
        expired: boolean
        endsAt: number
      }
    } catch {
      return { expired: true, endsAt: 0 }
    }
  }
  enforceTrial() {
    if (!this.trial.expired) return false
    if (this.active) this.run({ op: 'end' })
    return true
  }
  get active() {
    return this.state.sessions.find((s) => !s.end)
  }
  private save(d: Delta) {
    if (!this.phone.commit(JSON.stringify(d)))
      fail('Storage unavailable. Check free space. No change was saved.')
    const current = d.replace ? blank() : this.state
    this.state = {
      ...current,
      settings: d.settings ?? current.settings,
      sessions: merge(current.sessions, d.sessions),
      pins: merge(current.pins, d.pins),
    }
  }
  restore(raw: string) {
    if (this.active) fail('End LIVE before restoring.')
    const checked = snapshot.safeParse(JSON.parse(raw))
    if (!checked.success) fail('This is not a valid Android backup.')
    const data = checked.data
    if (
      !confirm(
        'Replace local records with ' +
          data.pins.length +
          ' entries from this backup? Back up your current records first.',
      )
    )
      return
    this.save({
      replace: true,
      settings: data.settings,
      sessions: data.sessions.map(complete),
      pins: data.pins,
    })
    this.changed()
    return 'Records restored.'
  }
  private pause(reason: string) {
    clearTimeout(this.timer)
    this.phone.stop()
    const s = this.active
    this.phase = 'gap'
    this.status = reason
    if (s && !s.gap) {
      try {
        this.save({ sessions: [{ ...s, gap: true, gaps: s.gaps + 1 }] })
      } catch {
        this.status = 'Storage failed. Check missed pins and free up space.'
      }
    }
    this.changed()
  }
  connect(name: string, authorized: boolean) {
    if (this.enforceTrial()) fail('Trial expired. Contact the provider for the full version.')
    if (!authorized) fail('Confirm your permissions before starting.')
    const host = normalized(name)
    if (!/^[a-z0-9._]{1,24}$/.test(host)) fail('Enter the TikTok host username.')
    if (!this.phone.saved()) fail('Save your Euler key in Settings first.')
    if (Date.now() < this.cooldown) fail('Wait a minute before reconnecting.')
    const last = this.active
    if (last && (this.phase !== 'gap' || last.host !== host)) fail('End the current LIVE first.')
    const s: Session = last
      ? { ...last, gap: false }
      : { host, id: uuid(), start: Date.now(), end: null, gap: false, gaps: 0, interrupted: false }
    if (!this.phone.start(host)) fail('Could not start. Check your saved Euler key.')
    try {
      this.save({ sessions: [s], settings: { ...this.state.settings, host } })
    } catch (e) {
      this.phone.stop()
      throw e
    }
    this.status = 'Connecting to @' + host + '…'
    this.phase = 'waiting'
    this.timer = setTimeout(
      () => this.pause('No room events received. Check the broadcast and reconnect.'),
      30000,
    )
    this.changed()
  }
  receive(kind: string, raw: string) {
    if (this.enforceTrial()) return
    const active = this.active
    if (!active || this.phase === 'gap') return
    if (kind === 'closed') {
      if (raw === '4429') this.cooldown = Date.now() + 60000
      this.pause(closed(Number(raw), active.host!))
      return
    }
    if (kind === 'error') {
      this.pause('Euler connection error. Check your network and key.')
      return
    }
    if (kind === 'open') {
      this.status = 'Waiting for room events…'
      this.changed()
      return
    }
    if (kind !== 'frame') return
    let messages
    try {
      messages = decodeFrame(raw)
    } catch {
      this.status = 'Unreadable frame. Check TikTok for missed pins.'
      this.changed()
      return
    }
    for (const msg of messages) {
      const packet = unpack(msg)
      if (!packet) continue
      if (packet.kind === 'end') {
        this.pause('Broadcast disconnected. Check missed pins.')
        return
      }
      if (packet.kind === 'error') {
        this.status = 'Unreadable event. Check TikTok for missed pins.'
        this.changed()
        continue
      }
      let s = this.active!
      if (s.room && packet.room && s.room !== packet.room) {
        this.pause('Room changed. End LIVE and start again.')
        return
      }
      try {
        if (packet.room && !s.room) {
          s = { ...s, room: packet.room }
          this.save({ sessions: [s] })
        }
        if (this.phase !== 'connected') {
          clearTimeout(this.timer)
          this.phase = 'connected'
          this.status = 'Listening for pins on @' + s.host
          this.changed()
        }
        if (!packet.data) continue
        const value = pinnedComment(packet.data, s.room)
        if (!value) continue
        if (
          this.state.pins.some(
            (p) =>
              p.source === value.source &&
              (p.session === s.id || (!!s.room && p.live?.room === s.room)),
          )
        )
          continue
        const checked = entry.safeParse({
          ...value,
          id: uuid(),
          session: s.id,
          at: Date.now(),
          discarded: false,
          sale: null,
          history: [],
          draft: { item: '', amount: '' },
        })
        if (!checked.success) {
          this.status = 'One pin could not be read. Check the comment in TikTok.'
          this.changed()
          continue
        }
        this.save({ pins: [checked.data] })
        this.changed(checked.data)
      } catch {
        this.pause('Could not save a pin. Check storage and missed pins.')
        return
      }
    }
  }
  run(request: Command): Reply {
    if ((request.op === 'manual' || request.op === 'record') && this.trial.expired)
      fail('Trial expired. Contact the provider for the full version. Your records remain available.')
    const parsed = command.safeParse(request)
    if (!parsed.success) fail('Check all required fields.')
    const r = parsed.data
    const now = Date.now()
    const active = this.active
    const state = this.state
    if (r.op === 'end') {
      if (!active) fail('No active LIVE.')
      this.save({ sessions: [{ ...active, end: Math.max(active.start, now), gap: false }] })
      this.phone.stop()
      clearTimeout(this.timer)
      this.phase = 'idle'
      this.status = ''
      return { state: this.state, message: 'LIVE ended. Pending pins are saved.' }
    }
    if (r.op === 'settings') {
      this.save({ settings: r.value })
      return { state: this.state, message: 'Settings saved.' }
    }
    if (r.op === 'export') {
      this.phone.document('csv', csv(filtered(state.pins, r.filters)))
      return {}
    }
    if (r.op === 'backup') {
      const body = JSON.stringify(state)
      if (new TextEncoder().encode(body).length > 16 * 1024 * 1024)
        fail('Backup exceeds the 16 MB restore limit.')
      this.phone.document('json', body)
      return {}
    }
    if (r.op === 'restore' || r.op === 'reset') {
      if (active) fail('End LIVE first.')
      if (r.op === 'restore') {
        this.phone.document('restore', '')
        return {}
      }
      if (
        !confirm(
          'Clear all sales, pins and settings? Back up first. Your Euler key stays on the device.',
        )
      )
        return {}
      if (!confirm('Reset permanently? This cannot be undone.')) return {}
      this.save({ replace: true, settings: blank().settings })
      return { state: this.state, message: 'Workspace reset.' }
    }
    let p: Pin
    const delta: Delta = {}
    if (r.op === 'manual') {
      const session = active ?? state.sessions.find((s) => !s.host && day(s.start) === day(now))
      const id = session?.id ?? uuid()
      if (!session)
        delta.sessions = [{ id, start: now, end: now, interrupted: false, gap: false, gaps: 0 }]
      p = entry.parse({
        session: id,
        at: now,
        customer: r.customer.trim(),
        operator: '',
        comment: r.comment.trim(),
        id: uuid(),
        source: 'manual:' + uuid(),
        draft: { item: '', amount: '' },
        history: [],
        sale: null,
        discarded: false,
      })
    } else if ('id' in r) {
      const found = state.pins.find((p) => p.id === r.id)
      if (!found || found.discarded) fail('Record no longer available.')
      p = { ...found, history: [...found.history] }
    } else return fail('Unsupported request.')
    const previous = p.sale
    if (r.op === 'draft' || r.op === 'discard' || r.op === 'record') {
      if (previous) fail('Already saved.')
    } else if (r.op !== 'manual' && (!previous || previous.cancelled))
      fail('This sale cannot be changed.')
    if (r.op === 'draft') {
      p.draft = { item: r.item, amount: r.amount }
      this.save({ pins: [p] })
      return { state: this.state }
    }
    if (r.op === 'print') {
      const html = receipt({ ...p, sale: previous! }, state.settings, r.width)
      const text = [
        state.settings.shop,
        stamp(p.at),
        buyerLabel(p),
        'Item ' + previous!.item,
        php(previous!.cents),
        ...(state.settings.comment ? [p.comment] : []),
      ].join('\n')
      if (this.phone.printTicket) this.phone.printTicket(html, text, Number(r.width))
      else this.phone.printSlip(html, Number(r.width))
      return {}
    }
    if (r.op === 'discard') p.discarded = true
    else if (r.op === 'payment') p.sale = { ...previous!, paid: r.paid }
    else if (r.op === 'cancel') p.sale = { ...previous!, cancelled: true }
    else if (r.op === 'manual' || r.op === 'record' || r.op === 'edit') {
      if (r.op === 'record' && p.live?.review && !r.reviewed) fail('Verify the original comment first.')
      const values = parseSale(r.item, r.amount)
      if (
        !r.confirmed &&
        state.pins.some(
          (o) =>
            o.id !== p.id &&
            o.session === p.session &&
            normalized(o.customer) === normalized(p.customer) &&
            o.sale &&
            !o.sale.cancelled &&
            o.sale.item.toLowerCase() === values.item.toLowerCase(),
        )
      )
        return { duplicate: true }
      p.sale = {
        ...values,
        paid: previous?.paid ?? false,
        cancelled: false,
        saved: previous?.saved ?? now,
      }
      p.draft = { item: '', amount: '' }
      if (r.op !== 'edit') delta.settings = { ...state.settings, width: r.paper }
    } else return fail('Invalid change.')
    p.history.push({
      at: now,
      action: r.op === 'manual' ? 'record' : r.op === 'payment' ? (r.paid ? 'paid' : 'unpaid') : r.op,
      reason: 'reason' in r ? r.reason.trim() : '',
      previous,
    })
    this.save({ ...delta, pins: [p] })
    return {
      state: this.state,
      recorded: p.id,
      message: r.op === 'manual' || r.op === 'record' ? 'Sale saved.' : 'Updated.',
    }
  }
}
