import { describe, expect, it } from 'vitest'
import { parseResults } from './onemap'

const row = (overrides: Record<string, string>) => ({
  SEARCHVAL: 'TAMPINES SUNRISE',
  ADDRESS: '702 TAMPINES STREET 71 SINGAPORE 520702',
  LATITUDE: '1.3561725371375',
  LONGITUDE: '103.937479923002',
  ...overrides,
})

describe('parseResults', () => {
  it('maps OneMap rows to places', () => {
    const places = parseResults({ results: [row({})] })
    expect(places).toEqual([
      {
        name: 'TAMPINES SUNRISE',
        address: '702 TAMPINES STREET 71 SINGAPORE 520702',
        lat: 1.3561725371375,
        lng: 103.937479923002,
      },
    ])
  })

  it('drops rows without usable coordinates', () => {
    const places = parseResults({
      results: [row({ LATITUDE: 'NIL' }), row({ SEARCHVAL: 'GOOD' })],
    })
    expect(places.map((p) => p.name)).toEqual(['GOOD'])
  })

  it('caps the result list', () => {
    const places = parseResults({ results: Array.from({ length: 20 }, () => row({})) })
    expect(places.length).toBeLessThanOrEqual(6)
  })

  it('tolerates junk payloads', () => {
    expect(parseResults(null)).toEqual([])
    expect(parseResults({})).toEqual([])
    expect(parseResults({ results: 'nope' })).toEqual([])
  })
})
