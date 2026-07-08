import { describe, expect, it } from 'vitest'
import { maxAcrossStarts } from './multistart'

describe('maxAcrossStarts', () => {
  it('returns null with no starts', () => {
    expect(maxAcrossStarts([])).toBeNull()
  })

  it('keeps the slowest reachable time for every destination', () => {
    const a = new Uint8Array([5, 20, 40])
    const b = new Uint8Array([8, 15, 55])
    expect(Array.from(maxAcrossStarts([a, b])!)).toEqual([8, 20, 55])
  })

  it('keeps destinations unreachable when any start cannot reach them', () => {
    const a = new Uint8Array([10, 255, 25])
    const b = new Uint8Array([12, 30, 255])
    expect(Array.from(maxAcrossStarts([a, b])!)).toEqual([12, 255, 255])
  })

  it('rejects mismatched field sizes', () => {
    const a = new Uint8Array([1, 2])
    const b = new Uint8Array([1])
    expect(() => maxAcrossStarts([a, b])).toThrow(/length mismatch/)
  })
})
