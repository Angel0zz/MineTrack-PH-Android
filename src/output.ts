import { buyerLabel, stamp, day, clock, php, type Recorded, type Settings } from './model.ts'
function cell(value: string) {
  const safe = /^[\s\u0000-\u001f\u200B]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}
export function csv(rows: Recorded[]) {
  const records = rows.map((p) => [
    day(p.at),
    clock(p.at),
    p.customer || buyerLabel(p),
    p.sale.item,
    p.comment,
    (p.sale.cents / 100).toFixed(2),
    p.sale.cancelled ? 'Cancelled' : 'Recorded',
    p.sale.paid ? 'Paid' : 'Unpaid',
    p.session,
    p.id,
  ])
  return (
    '\uFEFF' +
    [
      [
        'Date (PH)',
        'Time (PH)',
        'Customer',
        'Item number (import as text)',
        'Original comment',
        'Amount PHP',
        'Status',
        'Payment',
        'Session ID',
        'Record ID',
      ],
      ...records,
    ]
      .map((r) => r.map(cell).join(','))
      .join('\r\n')
  )
}
const html = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
export function receipt(p: Recorded, settings: Settings, width: Settings['width']) {
  return (
    '<!doctype html><html><head><meta charset="utf-8">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">' +
    '<style>@page{margin:0}*{box-sizing:border-box}body{width:' +
    width +
    'mm;margin:0;padding:2mm 3mm 1mm;font:12px/1.4 monospace;color:#000;overflow-wrap:anywhere}' +
    'h1,h2,footer{text-align:center;font-size:15px}h1,h2{margin:6px 0}p{white-space:pre-wrap;margin:5px 0}footer{font-size:10px}hr{border:0;border-top:1px dashed}</style></head>' +
    '<body><h1>' +
    html(settings.shop) +
    '</h1><p>' +
    stamp(p.at) +
    ' PH</p><hr><p>Customer ' +
    html(buyerLabel(p)) +
    '</p>' +
    '<p>Item no. ' +
    html(p.sale.item) +
    '</p><h2>' +
    php(p.sale.cents) +
    '</h2>' +
    (settings.comment ? '<p>' + html(p.comment) + '</p>' : '') +
    '<hr><footer>' +
    (p.live ? '' : 'MANUAL · ') +
    'ITEM SLIP<br>MineTrack PH</footer></body></html>'
  )
}
