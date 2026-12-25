import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  buyerLabel,
  php,
  stamp,
  type Draft,
  type Settings,
  type Command,
  type Reply,
  type Pin,
} from './model.ts'

export type Run = (cmd: Command) => Promise<Reply>
export type Common = { run: Run; busy: boolean; close: () => void; feedback: ReactNode }
export function Modal({
  title,
  close,
  busy,
  children,
}: {
  title: string
  children: ReactNode
  busy: boolean
  close: () => void
}) {
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = el.current!
    node.showModal()
    node.querySelector<HTMLInputElement>('[data-first]')?.focus()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={el}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <div className="dialoghead">
        <h2>{title}</h2>
        <button aria-label="Close" disabled={busy} onClick={close}>
          ✕
        </button>
      </div>
      {children}
    </dialog>
  )
}

export function Width({
  width,
  set,
}: {
  width: Settings['width']
  set: (w: Settings['width']) => void
}) {
  return (
    <label>
      Paper width
      <select value={width} onChange={(e) => set(e.target.value === '58' ? '58' : '80')}>
        <option value="58">58 mm thermal</option>
        <option value="80">80 mm thermal</option>
      </select>
    </label>
  )
}
export type Mode = 'record' | 'edit' | 'cancel' | 'history'
const titles = {
  record: 'New pinned comment',
  edit: 'Edit transaction',
  cancel: 'Cancel transaction',
  history: 'Transaction history',
}
export function SaleDialog({
  pin,
  mode,
  run,
  busy,
  feedback,
  close,
  settings,
  update,
  advance,
}: Common & {
  pin: Pin
  mode: Mode
  settings: Settings
  update: (draft: Draft) => void
  advance: (r: Reply) => void
}) {
  const [d, set] = useState(
    pin.sale ? { item: pin.sale.item, amount: (pin.sale.cents / 100).toFixed(2) } : pin.draft,
  )
  const [reviewed, confirmReview] = useState(false)
  const [reason, setReason] = useState('')
  const [paper, setPaper] = useState(settings.width)
  const lock = useRef(false)
  function change(next: Draft) {
    set(next)
    if (mode === 'record') update(next)
  }
  async function submit(print: boolean) {
    if (lock.current || busy) return
    lock.current = true
    try {
      const id = pin.id
      const cmd: Command =
        mode === 'record'
          ? { op: 'record', id, ...d, confirmed: false, paper, reviewed }
          : mode === 'edit'
            ? { op: 'edit', id, ...d, confirmed: false, reason }
            : { op: 'cancel', id, reason }
      let r = await run(cmd)
      if (r.duplicate && 'confirmed' in cmd) {
        if (!confirm('This customer already has this item in this session. Save another entry anyway?'))
          return
        r = await run({ ...cmd, confirmed: true })
      }
      if (r.error || !r.state || r.duplicate) return
      if (mode === 'record') {
        if (print) await run({ op: 'print', id, width: paper })
        advance(r)
      } else close()
    } finally {
      lock.current = false
    }
  }
  async function discard() {
    if (!confirm('Discard this pending pin and its draft?')) return
    const r = await run({ op: 'discard', id: pin.id })
    if (r.state) advance(r)
  }
  return (
    <Modal title={titles[mode]} close={close} busy={busy}>
      <div className="comment">
        <b>{buyerLabel(pin)}</b>
        <br />
        {pin.comment}
        <br />
        <small>
          {stamp(pin.at)}
          {pin.operator ? ' · Pinned by @' + pin.operator : ''}
        </small>
      </div>
      {mode === 'history' ? (
        <>
          <p className="source">{pin.live ? 'Source pin · ' + pin.source : 'Manual input'}</p>
          {pin.history.map((log, i) => (
            <div className="event" key={i}>
              <strong>{log.action.replaceAll('-', ' ')}</strong> · {stamp(log.at)}
              {log.previous && (
                <div>
                  Before · {log.previous.item} · {php(log.previous.cents)} ·{' '}
                  {log.previous.paid ? 'Paid' : 'Unpaid'}
                </div>
              )}
              {log.reason && <p>{log.reason}</p>}
            </div>
          ))}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void submit(false)
          }}
        >
          {mode !== 'cancel' ? (
            <>
              <label>
                Customer
                <input readOnly value={buyerLabel(pin)} />
              </label>
              {mode === 'record' && pin.live?.review && (
                <label className="check caution">
                  <input
                    type="checkbox"
                    required
                    checked={reviewed}
                    onChange={(e) => confirmReview(e.target.checked)}
                  />
                  Incomplete pin data. I verified this customer and comment against TikTok.
                </label>
              )}
              <div className="pair">
                <label>
                  Item number
                  <input
                    data-first
                    required
                    maxLength={50}
                    placeholder="e.g. 0023"
                    value={d.item}
                    onChange={(e) => change({ ...d, item: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        document.getElementById('amount')?.focus()
                      }
                    }}
                  />
                </label>
                <label>
                  Amount (PHP)
                  <input
                    id="amount"
                    inputMode="decimal"
                    required
                    maxLength={18}
                    placeholder="0.00"
                    value={d.amount}
                    onChange={(e) => change({ ...d, amount: e.target.value })}
                  />
                </label>
              </div>
            </>
          ) : (
            <p className="cancelInfo">
              Item {pin.sale?.item} · {php(pin.sale!.cents)} will be excluded from totals.
            </p>
          )}
          {mode === 'record' ? (
            <Width width={paper} set={setPaper} />
          ) : (
            <label>
              Reason for {mode === 'edit' ? 'correction' : 'cancellation'}
              <input
                data-first
                required
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
          {feedback}
          <div className="actions bottom">
            {mode === 'record' ? (
              <>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => void submit(true)}
                >
                  Save &amp; Print
                </button>
                <button type="submit" disabled={busy}>
                  Save only
                </button>
                <button type="button" disabled={busy} onClick={close}>
                  Later
                </button>
                <button type="button" className="danger" disabled={busy} onClick={() => void discard()}>
                  Discard
                </button>
              </>
            ) : (
              <button disabled={busy} className={mode === 'cancel' ? 'danger' : 'primary'}>
                {mode === 'edit' ? 'Save changes' : 'Confirm cancellation'}
              </button>
            )}
          </div>
        </form>
      )}
    </Modal>
  )
}
