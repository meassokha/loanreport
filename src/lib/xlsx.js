// Minimal streaming .xlsx reader. Large LMS exports unzip to hundreds of MB of XML,
// so rows are parsed as the data inflates instead of building a whole workbook.

const u16 = (v, o) => v.getUint16(o, true)
const u32 = (v, o) => v.getUint32(o, true)

async function readZipEntries(blob) {
  const tailSize = Math.min(blob.size, 66000)
  const tail = new DataView(await blob.slice(blob.size - tailSize).arrayBuffer())
  let end = -1
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (u32(tail, i) === 0x06054b50) { end = i; break }
  }
  if (end < 0) throw new Error('Not a valid .xlsx file')
  const count = u16(tail, end + 10)
  const size = u32(tail, end + 12)
  const offset = u32(tail, end + 16)
  if (offset === 0xffffffff) throw new Error('File is too large (ZIP64 is not supported)')
  const dir = new DataView(await blob.slice(offset, offset + size).arrayBuffer())
  const entries = new Map()
  let p = 0
  for (let i = 0; i < count; i++) {
    const nameLen = u16(dir, p + 28)
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen))
    entries.set(name, {
      method: u16(dir, p + 10),
      compressedSize: u32(dir, p + 20),
      headerOffset: u32(dir, p + 42),
    })
    p += 46 + nameLen + u16(dir, p + 30) + u16(dir, p + 32)
  }
  return entries
}

async function entryStream(blob, entry) {
  const head = new DataView(await blob.slice(entry.headerOffset, entry.headerOffset + 30).arrayBuffer())
  const start = entry.headerOffset + 30 + u16(head, 26) + u16(head, 28)
  const raw = blob.slice(start, start + entry.compressedSize).stream()
  const bytes = entry.method === 0 ? raw : raw.pipeThrough(new DecompressionStream('deflate-raw'))
  return bytes.pipeThrough(new TextDecoderStream())
}

// Calls onChunk with each complete `<tag ...>...</tag>` block of an XML entry.
async function eachElement(blob, entry, tag, onElement) {
  const close = `</${tag}>`
  const reader = (await entryStream(blob, entry)).getReader()
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += value
    let from = 0
    let at
    while ((at = buf.indexOf(close, from)) >= 0) {
      onElement(buf.slice(from, at))
      from = at + close.length
    }
    buf = buf.slice(from)
  }
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
function decodeXml(s) {
  if (s.indexOf('&') < 0) return s
  return s.replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) => {
    if (e[0] !== '#') return ENTITIES[e] ?? m
    return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
  })
}

const TEXT = /<t(?:\s[^>]*)?>([^<]*)<\/t>/g
function textOf(xml) {
  let out = ''
  for (const m of xml.matchAll(TEXT)) out += m[1]
  return decodeXml(out)
}

function columnIndex(letters) {
  let n = 0
  for (let i = 0; i < letters.length; i++) n = n * 26 + letters.charCodeAt(i) - 64
  return n - 1
}

const CELL = /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g
const VALUE = /<v>([^<]*)<\/v>/

function parseRow(xml, shared) {
  const row = []
  for (const m of xml.matchAll(CELL)) {
    const body = m[3]
    if (!body) continue
    const attrs = m[2]
    let value
    if (attrs.includes('t="inlineStr"')) value = textOf(body)
    else {
      const v = VALUE.exec(body)
      if (!v) continue
      value = attrs.includes('t="s"') ? shared[Number(v[1])] : decodeXml(v[1])
    }
    row[columnIndex(m[1])] = value
  }
  return row
}

export async function readXlsxRows(blob, onRow) {
  const entries = await readZipEntries(blob)
  const shared = []
  const strings = entries.get('xl/sharedStrings.xml')
  if (strings) {
    await eachElement(blob, strings, 'si', (xml) => {
      shared.push(textOf(xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '')))
    })
  }
  const sheets = [...entries.keys()]
    .filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  if (!sheets.length) throw new Error('No worksheet found in this file')
  for (const name of sheets) {
    await eachElement(blob, entries.get(name), 'row', (xml) => onRow(parseRow(xml, shared), name))
  }
}
