import { describe, expect, it } from 'vitest'
import { resolveDragTarget } from './useMobileSheetGesture'

describe('resolveDragTarget', () => {
  it('opens after an opening drag crosses its distance threshold', () => {
    expect(resolveDragTarget('opening', 0.34, 0)).toBe('closed')
    expect(resolveDragTarget('opening', 0.35, 0)).toBe('open')
  })

  it('closes after a closing drag crosses its distance threshold', () => {
    expect(resolveDragTarget('closing', 0.66, 0)).toBe('open')
    expect(resolveDragTarget('closing', 0.65, 0)).toBe('open')
    expect(resolveDragTarget('closing', 0.64, 0)).toBe('closed')
  })

  it('lets a directional flick override distance', () => {
    expect(resolveDragTarget('opening', 0.1, 0.4)).toBe('open')
    expect(resolveDragTarget('closing', 0.9, -0.4)).toBe('closed')
  })
})
