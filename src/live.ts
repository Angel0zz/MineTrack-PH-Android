export function uuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return [...bytes]
    .map((v, i) => ([4, 6, 8, 10].includes(i) ? '-' : '') + v.toString(16).padStart(2, '0'))
    .join('')
}
type Fields = Record<string, unknown>
const object = (v: unknown): Fields =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Fields) : {}
const id = (v: unknown) => (typeof v === 'string' && /^[1-9]\d{0,19}$/.test(v) ? v : undefined)
function username(user: Fields) {
  for (const field of [user.uniqueId, user.unique_id, user.displayId]) {
    if (typeof field === 'string' && /^@?[a-zA-Z0-9._]{1,100}$/.test(field))
      return field.replace(/^@/, '')
  }
  return ''
}
export function decodeFrame(raw: unknown): Fields[] {
  if (raw instanceof ArrayBuffer) raw = new TextDecoder('utf-8', { fatal: true }).decode(raw)
  if (typeof raw !== 'string' || raw.length > 8 * 1024 * 1024) throw Error()
  // Preserve unquoted 64-bit IDs without passing them through JS number rounding.
  // Quote integers outside strings so WebViews without reviver context retain full IDs.
  const body = JSON.parse(
    raw.replace(/"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g, (value) =>
      value.startsWith('"') ? value : JSON.stringify(value),
    ),
  )
  const messages = Array.isArray(body) ? body : (object(body).messages ?? [body])
  if (!Array.isArray(messages)) throw Error()
  return messages.map(object)
}

export function pinnedComment(data: Fields, room?: string) {
  const action = (
    typeof data.action === 'string' || typeof data.action === 'number' ? String(data.action) : ''
  ).toUpperCase()
  if (['2', 'UNPIN', 'PIN_CANCEL', 'CANCEL', 'UN_PIN', 'UNPIN_MESSAGE', 'CANCEL_PIN'].includes(action))
    return
  const chat = object(data.chatMessage ?? data.chat_message)
  const comment = chat.comment ?? chat.content
  if (typeof comment !== 'string' || !comment.trim()) return
  const user = object(chat.user)
  const customer = username(user)
  const op = object(data.operator)
  const common = object(data.common)
  const original = object(chat.common)
  const pinId = id(data.pinId) ?? id(data.pinMsgId)
  const chatId = id(original.msgId)
  const eventId = id(common.msgId)
  const pinTime = id(data.pinTime) ?? id(common.createTime)
  const chatTime = id(original.createTime)
  const authorId = id(user.userId) ?? id(user.idStr) ?? id(user.id)
  const stable = pinId
    ? 'pin:' + pinId
    : chatId
      ? 'chat:' + chatId
      : eventId
        ? 'event:' + eventId
        : null
  // Prefer distinct identifiers. Do not collapse two customers who used the same words.
  const source = stable ?? 'unknown:' + uuid()
  return {
    source,
    customer,
    operator: username(op),
    comment,
    live: {
      room,
      pinId,
      chatId,
      eventId,
      authorId,
      pinTime,
      chatTime,
      review: !customer || !stable || !['1', 'PIN'].includes(action),
    },
  }
}

export function closed(code: number, host: string) {
  if (code === 4404)
    return (
      'Euler found no active LIVE for @' +
      host +
      ' (4404). Check the username and start the broadcast, then reconnect.'
    )
  if (code === 4429)
    return 'Euler connection limit reached (4429). Close other connections and wait before retrying.'
  if (code === 4005) return 'The TikTok broadcast ended. End LIVE to close this session.'
  if (code === 4401 || code === 4403)
    return 'Euler rejected access (' + code + '). Check your account and permissions.'
  return 'Disconnected (' + code + '). Check for missed pins before reconnecting.'
}

export function unpack(msg: Fields) {
  const type = msg.type ?? msg.method
  const data = object(msg.data ?? msg.payload)
  if (type === 'tiktok.disconnect') return { kind: 'end' } as const
  if (type === 'decodeError') return { kind: 'error' } as const
  const pin = type === 'roomPin' || type === 'WebcastRoomPinMessage'
  if (
    typeof type !== 'string' ||
    (!pin && type !== 'roomInfo' && type !== 'tiktok.connect' && !type.startsWith('Webcast'))
  )
    return
  const room =
    id(object(data.common).roomId) ??
    id(object(object(data.chatMessage ?? data.chat_message).common).roomId) ??
    (type === 'roomInfo' ? (id(data.roomId) ?? id(data.id_str) ?? id(data.id)) : undefined)
  return { kind: 'event', room, data: pin ? data : undefined } as const
}
