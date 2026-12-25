import { useEffect, useState, useRef, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  buyerLabel,
  php,
  day,
  clock,
  stamp,
  clear,
  filtered,
  total,
  UserError,
  type Settings,
  type Pin,
  type Reply,
  type Filters,
} from './model.ts'
import { Modal, SaleDialog, Width, type Run, type Common, type Mode } from './forms.tsx'
import { Workspace } from './workspace.ts'

const paths = {
  pin: 'M6 3h12l-2 3v5l3 3v2H5v-2l3-3V6zM12 16v6',
  plus: 'M12 5v14M5 12h14',
  live: 'M8 8a6 6 0 0 0 0 8m8 0a6 6 0 0 0 0-8M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  settings: 'M3 7h4m4 0h10M7 5h4v4H7zM3 17h10m4 0h4m-8-2h4v4h-4z',
  receipt: 'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6m-6 4h4',
  down: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  paid: 'M4 12l5 5L20 6',
  wallet: 'M20 8H5a2 2 0 0 1 0-4h12v4M3 6v12q0 2 2 2h15V8m0 4h-6v4h6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  box: 'M4 7h16v14H4zM8 9V6a4 4 0 0 1 8 0v3',
  stop: 'M5 5h14v14H5z',
}
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="21"
      height="21"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
type Popup = { kind: 'manual' | 'settings' | 'start' } | { kind: Mode; id: string }
function Manual({ run, close, busy, feedback, width }: { width: Settings['width'] } & Common) {
  const [customer, buyer] = useState('')
  const [comment, note] = useState('')
  const [item, number] = useState('')
  const [amount, price] = useState('')
  const lock = useRef(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current) return
    lock.current = true
    try {
      const print = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'print'
      const cmd = {
        op: 'manual' as const,
        customer,
        item,
        amount,
        comment,
        paper: width,
        confirmed: false,
      }
      let result = await run(cmd)
      if (result.duplicate && confirm('Already recorded for this customer and item. Save again?'))
        result = await run({ ...cmd, confirmed: true })
      if (!result.recorded) return
      if (print) await run({ op: 'print', id: result.recorded, width })
      close()
    } finally {
      lock.current = false
    }
  }
  return (
    <Modal title="Manual input" close={close} busy={busy}>
      <form onSubmit={submit}>
        <label>
          Customer
          <input
            data-first
            required
            maxLength={100}
            value={customer}
            onChange={(e) => buyer(e.target.value)}
            placeholder="Name or @username"
          />
        </label>
        <div className="pair">
          <label>
            Item number
            <input
              required
              maxLength={50}
              value={item}
              onChange={(e) => number(e.target.value)}
              placeholder="e.g. 0023"
            />
          </label>
          <label>
            Amount (PHP)
            <input
              required
              inputMode="decimal"
              maxLength={18}
              value={amount}
              onChange={(e) => price(e.target.value)}
              placeholder="0.00"
            />
          </label>
        </div>
        <label>
          Comment (optional)
          <textarea
            rows={2}
            maxLength={1000}
            value={comment}
            onChange={(e) => note(e.target.value)}
            placeholder="Original comment or note"
          />
        </label>
        {feedback}
        <div className="actions bottom">
          <button disabled={busy} className="primary">
            Save sale
          </button>
          <button value="print" disabled={busy}>
            Save &amp; Print
          </button>
        </div>
      </form>
    </Modal>
  )
}
function Preferences({
  run,
  settings,
  active,
  busy,
  feedback,
  close,
}: Common & { settings: Settings; active: boolean }) {
  const [v, set] = useState(settings)
  const [saved, update] = useState(window.Phone.saved())
  useEffect(() => {
    const refresh = () => update(window.Phone.saved())
    window.addEventListener('notice', refresh)
    return () => window.removeEventListener('notice', refresh)
  }, [])
  return (
    <Modal title="Settings" close={close} busy={busy}>
      <section className="config">
        <b>Euler API key</b>
        <p>
          {saved
            ? 'Encrypted on this device.'
            : 'Add your own key for LIVE. Manual input works without one.'}
        </p>
        <div className="actions">
          <button disabled={active} onClick={() => window.Phone.setup()}>
            {saved ? 'Replace key' : 'Add Euler key'}
          </button>
          {saved && (
            <button
              className="danger"
              disabled={active}
              onClick={() => {
                if (confirm('Remove this device’s saved key?') && window.Phone.removeKey())
                  update(false)
              }}
            >
              Remove key
            </button>
          )}
        </div>
        {active && <small>End LIVE before changing your key.</small>}
      </section>
      <button onClick={() => window.Phone.printerSettings?.()}>Printer Settings</button>
      <p>
        Choose Android print service or connect an MXW01 BLE mini printer. Paper width and comment
        options below apply to claim tickets. MXW01 uses fixed 384-dot width.
      </p>
      {feedback}
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if ((await run({ op: 'settings', value: v })).state) close()
        }}
      >
        <label>
          Shop name
          <input
            required
            maxLength={80}
            value={v.shop}
            onChange={(e) => set({ ...v, shop: e.target.value })}
          />
        </label>
        <Width width={v.width} set={(width) => set({ ...v, width })} />
        <label className="check">
          <input
            type="checkbox"
            checked={v.comment}
            onChange={(e) => set({ ...v, comment: e.target.checked })}
          />
          Include comment on receipt
        </label>
        <button className="primary" disabled={busy}>
          Save settings
        </button>
      </form>
      <h3>Local records</h3>
      <p>Backups include customer details. Keep the file private. Your key stays on this device.</p>
      <div className="actions">
        <button onClick={() => void run({ op: 'backup' })}>Back up</button>
        <button disabled={active} onClick={() => void run({ op: 'restore' })}>
          Restore
        </button>
        <button
          className="danger"
          disabled={active}
          onClick={async () => {
            if ((await run({ op: 'reset' })).state) close()
          }}
        >
          Reset
        </button>
      </div>
      <small>MineTrack PH · Android 1.0 preview</small>
    </Modal>
  )
}
function Start({
  host,
  close,
  settings,
  start,
  feedback,
}: {
  host: string
  close: () => void
  settings: () => void
  start: (host: string) => void
  feedback: React.ReactNode
}) {
  const [name, set] = useState(host)
  const [ok, allow] = useState(false)
  return (
    <Modal title="Start LIVE" close={close} busy={false}>
      {!window.Phone.saved() ? (
        <>
          <p>Enter your own Euler API key in Settings to capture pinned comments.</p>
          <button className="primary" onClick={settings}>
            Open settings
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (ok) start(name)
          }}
        >
          <label>
            LIVE host
            <input
              data-first
              required
              maxLength={25}
              placeholder="@yourshop"
              value={name}
              autoCapitalize="none"
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <p>
            Keep MineTrack open during the broadcast. New pins go into the queue. Each sale needs your
            confirmation.
          </p>
          <label className="check caution">
            <input type="checkbox" checked={ok} onChange={(e) => allow(e.target.checked)} required />I
            have permission for Euler direct access, TikTok capture and local storage of these comments.
          </label>
          {feedback}
          <button className="primary" disabled={!ok}>
            Connect LIVE
          </button>
        </form>
      )}
    </Modal>
  )
}

function App({ db }: { db: Workspace }) {
  const [, render] = useState(0)
  const [notice, say] = useState('')
  const [error, warn] = useState('')
  const [modal, popup] = useState<Popup | null>(null)
  const [f, set] = useState<Filters>(clear)
  const [expanded, toggle] = useState(false)
  const [limit, more] = useState(40)
  const state = db.state
  const trial = db.trial
  const active = db.active
  const waiting = (p: Pin) => !p.sale && !p.discarded
  const queue = state.pins.filter(waiting)
  const records = filtered(state.pins, f)
  const valid = filtered(state.pins, clear).filter((p) => !p.sale.cancelled)
  const customers = [...new Set(valid.map((p) => p.customer.toLowerCase()).filter(Boolean))].sort()
  const hasFilters = Object.values(f).some(Boolean)
  function show(m: Popup) {
    warn('')
    say('')
    popup(m)
  }
  function close() {
    warn('')
    popup(null)
  }
  function problem(error: unknown) {
    warn(
      error instanceof UserError
        ? error.message
        : 'Could not complete the action. Check your file or storage.',
    )
  }
  const run: Run = async (cmd) => {
    try {
      const reply = db.run(cmd)
      if (cmd.op !== 'draft') {
        warn('')
        if (reply.message) say(reply.message)
      }
      if (cmd.op === 'reset' && reply.state) set(clear)
      render((n) => n + 1)
      return reply
    } catch (e) {
      problem(e)
      return { error: 'Failed' }
    }
  }
  useEffect(() => {
    const tick = () => {
      try {
        db.enforceTrial()
        render((n) => n + 1)
      } catch (e) {
        problem(e)
      }
    }
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [db])
  useEffect(() => {
    db.changed = (pin) => {
      render((n) => n + 1)
      if (pin) popup((current) => current ?? { kind: 'record', id: pin.id })
    }
    window.fromPhone = (kind, value) => {
      try {
        if (kind === 'trial') {
          db.enforceTrial()
          render((n) => n + 1)
          return
        }
        if (kind === 'notice') {
          say(value)
          warn('')
          window.dispatchEvent(new Event('notice'))
          return
        }
        if (kind === 'restore') {
          const msg = db.restore(value)
          if (msg) {
            close()
            set(clear)
            say(msg)
          }
          return
        }
        db.receive(kind, value)
      } catch (e) {
        problem(e)
      }
    }
    window.backPressed = () => {
      if (!document.querySelector('dialog[open]')) return false
      close()
      return true
    }
  }, [db])
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => say(''), 4200)
      return () => clearTimeout(id)
    }
  }, [notice])
  function connect(host: string) {
    try {
      db.connect(host, true)
      close()
    } catch (e) {
      problem(e)
    }
  }
  const feedback =
    error || notice ? (
      <div className={error ? 'error' : 'feedback'} role="status">
        {error || notice}
      </div>
    ) : null
  const common = { close, feedback, busy: false, run }
  const selected = modal && 'id' in modal ? state.pins.find((p) => p.id === modal.id) : undefined
  const metrics = [
    ['pin', 'Pending pins', queue.length],
    ['box', 'Items sold', valid.length],
    ['wallet', 'Total sales', php(total(valid))],
    ['paid', 'Paid', php(total(valid.filter((p) => p.sale.paid)))],
  ] as const
  return (
    <>
      <header>
        <div className="wrap bar">
          <span className="logo">
            <Icon name="pin" />
          </span>
          <h1>{state.settings.shop}</h1>
          <span className={'status ' + db.phase}>
            {active
              ? db.phase === 'connected'
                ? 'LIVE'
                : db.phase === 'gap'
                  ? 'Disconnected'
                  : 'Connecting'
              : 'Offline'}
          </span>
          <button className="gear" aria-label="Settings" onClick={() => show({ kind: 'settings' })}>
            <Icon name="settings" />
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="connection" role="status">
          {trial.expired
            ? 'Trial expired. Contact the provider for the full version. New sales and LIVE capture are disabled. Your records remain available for viewing, export and backup.'
            : '48-hour trial · Ends ' + stamp(trial.endsAt)}
        </div>
        <div className="toolbar">
          <div className="today">
            <h2>Sales workspace</h2>
            <small>{day(Date.now())} · Philippine time</small>
          </div>
          <div className="buttons">
            <button
              className="primary"
              disabled={trial.expired}
              onClick={() => show({ kind: 'manual' })}
            >
              <Icon name="plus" />
              Manual input
            </button>
            {active ? (
              <button
                className="danger"
                onClick={() => {
                  if (confirm('End LIVE and keep pending pins?')) void run({ op: 'end' })
                }}
              >
                <Icon name="stop" />
                End LIVE
              </button>
            ) : (
              <button className="blue" disabled={trial.expired} onClick={() => show({ kind: 'start' })}>
                <Icon name="live" />
                Start LIVE
              </button>
            )}
          </div>
        </div>
        {active ? (
          <div className="connection">
            <span>
              {db.status}
              {active.gaps > 0 ? ' · Check for missed pins.' : ''}
            </span>
            {db.phase === 'gap' && <button onClick={() => connect(active.host!)}>Reconnect</button>}
          </div>
        ) : (
          state.sessions.at(-1)?.interrupted && (
            <p>Previous session interrupted. Check for missed pins.</p>
          )
        )}
        {!modal && feedback}
        <div className="metrics">
          {metrics.map(([icon, label, value]) => (
            <div key={icon} className={'metric ' + icon}>
              <span>
                <Icon name={icon} />
              </span>
              <div>
                <small>{label}</small>
                <b>{value}</b>
              </div>
            </div>
          ))}
        </div>
        <section className="panel">
          <div className="row">
            <h2>
              Pending pins <i>{queue.length}</i>
            </h2>
            <small>{active ? 'Tap a pin to record' : 'All sessions'}</small>
          </div>
          {queue.length ? (
            <div className="queue">
              {queue.map((p) => (
                <button className="card" key={p.id} onClick={() => show({ kind: 'record', id: p.id })}>
                  <strong>{buyerLabel(p)}</strong>
                  <span>{p.comment}</span>
                  <small>
                    {p.live?.review ? 'Review · ' : ''}
                    {clock(p.at)}
                    {p.draft.item || p.draft.amount ? ' · Draft' : ''}
                  </small>
                </button>
              ))}
            </div>
          ) : (
            <div className="pendingEmpty">
              <Icon name="pin" />
              <span>
                {active
                  ? 'Waiting for pinned comments'
                  : 'Pinned comments will appear here during LIVE.'}
              </span>
            </div>
          )}
        </section>
        <section className="panel ledger">
          <div className="row">
            <h2>Transactions</h2>
            <button
              className="link"
              disabled={!records.length}
              onClick={() => void run({ op: 'export', filters: f })}
            >
              <Icon name="down" />
              Export CSV
            </button>
          </div>
          <div className="search">
            <label>
              <Icon name="search" />
              <input
                type="search"
                aria-label="Search"
                placeholder="Customer, item or comment"
                value={f.query}
                maxLength={150}
                onChange={(e) => set({ ...f, query: e.target.value })}
              />
            </label>
            <button
              className={expanded || hasFilters ? 'blue' : ''}
              onClick={() => toggle(!expanded)}
              aria-expanded={expanded}
            >
              <Icon name="filter" />
              Filters
            </button>
          </div>
          {expanded && (
            <div className="filters">
              <label>
                Customer
                <select value={f.customer} onChange={(e) => set({ ...f, customer: e.target.value })}>
                  <option value="">All customers</option>
                  {customers.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Session
                <select value={f.session} onChange={(e) => set({ ...f, session: e.target.value })}>
                  <option value="">All sessions</option>
                  {state.sessions
                    .slice()
                    .reverse()
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.host ? '@' + s.host + ' · ' + stamp(s.start) : 'Manual · ' + day(s.start)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Status
                <select
                  value={f.status}
                  onChange={(e) => set({ ...f, status: e.target.value as Filters['status'] })}
                >
                  <option value="">All statuses</option>
                  <option>Recorded</option>
                  <option>Cancelled</option>
                </select>
              </label>
              <label>
                Payment
                <select
                  value={f.payment}
                  onChange={(e) => set({ ...f, payment: e.target.value as Filters['payment'] })}
                >
                  <option value="">All payments</option>
                  <option>Paid</option>
                  <option>Unpaid</option>
                </select>
              </label>
              <button onClick={() => set(clear)}>Clear filters</button>
            </div>
          )}
          {records.length === 0 ? (
            <div className="empty">
              <span>
                <Icon name="receipt" />
              </span>
              <b>{hasFilters ? 'No matching transactions' : 'No sales yet'}</b>
              <small>
                {hasFilters
                  ? 'Try a different search or clear your filters.'
                  : 'Use Manual input or record a pinned comment.'}
              </small>
            </div>
          ) : (
            <>
              {records.slice(0, limit).map((p) => (
                <details className={'sale ' + (p.sale.cancelled ? 'cancelled' : '')} key={p.id}>
                  <summary>
                    <div>
                      <b>{buyerLabel(p)}</b>
                      <small>
                        {p.live ? 'LIVE' : 'Manual'} · {stamp(p.at)}
                      </small>
                    </div>
                    <div className="item">
                      #{p.sale.item}
                      <small>{p.comment}</small>
                    </div>
                    <div className="money">
                      <b>{php(p.sale.cents)}</b>
                      <small className={p.sale.paid ? 'green' : ''}>
                        {p.sale.cancelled ? 'Cancelled' : p.sale.paid ? 'Paid' : 'Unpaid'}
                      </small>
                    </div>
                    <span>⌄</span>
                  </summary>
                  {p.comment && <p className="original">{p.comment}</p>}
                  <div className="actions">
                    {!p.sale.cancelled && (
                      <>
                        <button
                          onClick={() => void run({ op: 'payment', id: p.id, paid: !p.sale.paid })}
                        >
                          {p.sale.paid ? 'Mark unpaid' : 'Mark paid'}
                        </button>
                        <button onClick={() => show({ kind: 'edit', id: p.id })}>Edit</button>
                        <button
                          onClick={() =>
                            void run({ op: 'print', id: p.id, width: state.settings.width })
                          }
                        >
                          Reprint
                        </button>
                        <button className="danger" onClick={() => show({ kind: 'cancel', id: p.id })}>
                          Cancel
                        </button>
                      </>
                    )}
                    <button onClick={() => show({ kind: 'history', id: p.id })}>History</button>
                  </div>
                </details>
              ))}
              {records.length > limit && <button onClick={() => more(limit + 40)}>Show more</button>}
              <div className="row subtotal">
                <small>{records.length} transactions · Excluding cancelled sales from total</small>
                <b>{php(total(records))}</b>
              </div>
            </>
          )}
        </section>
        <footer>MineTrack PH Trial · Records stored on this device</footer>
      </main>
      {modal?.kind === 'manual' && <Manual {...common} width={state.settings.width} />}
      {modal?.kind === 'settings' && (
        <Preferences {...common} settings={state.settings} active={!!active} />
      )}
      {modal?.kind === 'start' && (
        <Start
          close={close}
          settings={() => show({ kind: 'settings' })}
          start={connect}
          host={state.settings.host}
          feedback={feedback}
        />
      )}
      {modal && 'id' in modal && selected && (
        <SaleDialog
          key={selected.id}
          {...common}
          settings={state.settings}
          pin={selected}
          mode={modal.kind}
          update={(d) => void run({ op: 'draft', id: selected.id, ...d })}
          advance={(r) => {
            const next = r.state?.pins.find((p) => p.session === selected.session && waiting(p))
            popup(next ? { kind: 'record', id: next.id } : null)
          }}
        />
      )}
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
try {
  root.render(<App db={new Workspace(window.Phone)} />)
} catch {
  root.render(
    <main className="wrap">Cannot read local records. Keep app data intact and check free space.</main>,
  )
}
