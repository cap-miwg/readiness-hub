import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { saveAppearance, useAppearance } from './appearance'

const defaults = { density: 'comfortable', motion: 'automatic' }

describe('appearance preferences', () => {
  it('persists changes, updates mounted readers and restores them on a new mount', () => {
    const first = renderHook(useAppearance)
    const second = renderHook(useAppearance)
    act(() => { expect(saveAppearance({ density: 'compact', motion: 'reduce' })).toBe(true) })
    expect(first.result.current).toEqual({ density: 'compact', motion: 'reduce' })
    expect(second.result.current).toEqual(first.result.current)
    expect(JSON.parse(localStorage.getItem('rh.appearance')!)).toEqual(first.result.current)
    expect(document.documentElement).toHaveAttribute('data-density', 'compact')
    expect(document.documentElement).toHaveAttribute('data-motion', 'reduce')
    first.unmount()
    second.unmount()
    expect(renderHook(useAppearance).result.current).toEqual({ density: 'compact', motion: 'reduce' })
  })

  it.each(['broken json', 'null', '42', '"compact"', '{}', '{"density":"dense","motion":"all"}'])(
    'uses safe defaults for invalid stored value %s', raw => {
      localStorage.setItem('rh.appearance', raw)
      expect(renderHook(useAppearance).result.current).toEqual(defaults)
      expect(document.documentElement).toHaveAttribute('data-density', 'comfortable')
      expect(document.documentElement).toHaveAttribute('data-motion', 'automatic')
    },
  )

  it('updates a mounted reader when another browser tab changes storage', () => {
    const { result } = renderHook(useAppearance)
    act(() => {
      localStorage.setItem('rh.appearance', JSON.stringify({ density: 'compact', motion: 'automatic' }))
      window.dispatchEvent(new StorageEvent('storage', { key: 'rh.appearance' }))
    })
    expect(result.current).toEqual({ density: 'compact', motion: 'automatic' })
  })

  it('returns failure when browser storage cannot save the preference', () => {
    const set = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    try { expect(saveAppearance({ density: 'compact', motion: 'reduce' })).toBe(false) }
    finally { set.mockRestore() }
  })

  it('renders defaults when browser storage cannot be read', () => {
    const get = vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    try { expect(renderHook(useAppearance).result.current).toEqual(defaults) }
    finally { get.mockRestore() }
  })
})
