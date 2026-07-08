// Multi-start travel-time helpers.

/**
 * A destination is reachable by every start within t only when the slowest start
 * reaches it within t. With 255 as unreachable, byte-wise max gives exactly that
 * shared-reach field: any unreachable start keeps the destination unreachable.
 */
export function maxAcrossStarts(fields: readonly Uint8Array[]): Uint8Array | null {
  if (fields.length === 0) return null
  const length = fields[0].length
  const out = new Uint8Array(length)
  for (let i = 0; i < length; i++) {
    let max = 0
    for (const field of fields) {
      if (field.length !== length) {
        throw new Error(`travel-time field length mismatch: expected ${length}, got ${field.length}`)
      }
      if (field[i] > max) max = field[i]
    }
    out[i] = max
  }
  return out
}
