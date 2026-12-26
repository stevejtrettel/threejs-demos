/** An uncompressed PNG as a data URL. The format is the W3C PNG specification, with the pixels in
 * stored blocks of a zlib stream (RFC 1950 and 1951). Writing it here gives the page and a script
 * the same picture. */
export function pngURL(rgba: Uint8ClampedArray, width: number, height: number): string {
  const header = new Uint8Array(13)
  const view = new DataView(header.buffer)
  view.setUint32(0, width)
  view.setUint32(4, height)
  header.set([8, 6], 8) // eight bits in each of four channels

  // Each row starts with a byte that names its filter. Zero is none.
  const rows = new Uint8Array(height * (4 * width + 1))
  for (let j = 0; j < height; j++) {
    rows.set(rgba.subarray(4 * width * j, 4 * width * (j + 1)), j * (4 * width + 1) + 1)
  }
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  const file = concatenate([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', stored(rows)),
    chunk('IEND', new Uint8Array()),
  ])
  return 'data:image/png;base64,' + base64(file)
}

function chunk(name: string, data: Uint8Array): Uint8Array {
  const bytes = new Uint8Array(data.length + 12)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, data.length)
  bytes.set(
    [...name].map(letter => letter.charCodeAt(0)),
    4,
  )
  bytes.set(data, 8)
  view.setUint32(data.length + 8, crc32(bytes.subarray(4, data.length + 8)))
  return bytes
}

/** A zlib stream of blocks of at most 65535 bytes, none of them compressed. */
function stored(data: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array([0x78, 0x01])]
  for (let start = 0; start < data.length; start += 65535) {
    const block = data.subarray(start, start + 65535)
    const last = start + block.length === data.length
    const size = block.length
    parts.push(
      new Uint8Array([last ? 1 : 0, size & 255, size >> 8, ~size & 255, (~size >> 8) & 255]),
      block,
    )
  }
  const checksum = new Uint8Array(4)
  new DataView(checksum.buffer).setUint32(0, adler32(data))
  return concatenate([...parts, checksum])
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const byte of bytes) c = crcTable[(c ^ byte) & 255]! ^ (c >>> 8)
  return ~c >>> 0
}

function adler32(bytes: Uint8Array): number {
  let a = 1
  let b = 0
  for (const byte of bytes) {
    a = (a + byte) % 65521
    b = (b + a) % 65521
  }
  return b * 65536 + a
}

function concatenate(parts: readonly Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    whole.set(part, offset)
    offset += part.length
  }
  return whole
}

function base64(bytes: Uint8Array): string {
  let text = ''
  for (let i = 0; i < bytes.length; i += 8192)
    text += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(text)
}
