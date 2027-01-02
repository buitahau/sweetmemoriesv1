// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AddBlockPicker } from './add-block-picker'

afterEach(cleanup)

describe('AddBlockPicker', () => {
  it('lists all 7 options with descriptions as accessible buttons', () => {
    render(<AddBlockPicker position={0} onPick={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('dialog', { name: 'Add Block' })).toBeTruthy()
    for (const name of [
      'Text',
      'Timeline',
      'Gallery',
      'Carousel',
      '3×3 Photo Grid',
      'Hero',
      'Custom (blank)',
    ]) {
      expect(
        screen.getByRole('button', {
          name,
        }),
      ).toBeTruthy()
    }
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
  })

  it('picking Hero returns the Hero preset with a fresh UUID at the position', async () => {
    const onPick = vi.fn()
    render(<AddBlockPicker position={3} onPick={onPick} onClose={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Hero' }))
    expect(onPick).toHaveBeenCalledTimes(1)
    const block = onPick.mock.calls[0][0]
    expect(block).toMatchObject({ type: 'custom', name: 'Hero', position: 3 })
    expect(block.id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('Cancel calls onClose and does not pick', async () => {
    const onPick = vi.fn()
    const onClose = vi.fn()
    render(<AddBlockPicker position={0} onPick={onPick} onClose={onClose} />)
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
    expect(onPick).not.toHaveBeenCalled()
  })

  it('exposes the description separately from the name', () => {
    render(<AddBlockPicker position={0} onPick={vi.fn()} onClose={vi.fn()} />)
    const hero = screen.getByRole('button', { name: 'Hero' })
    expect(hero.getAttribute('aria-describedby')).toBe('add-block-hero-desc')
    expect(
      document.getElementById('add-block-hero-desc')?.textContent,
    ).toBeTruthy()
  })

  it('Escape (cancel event) calls onClose and does not pick', () => {
    const onPick = vi.fn()
    const onClose = vi.fn()
    render(<AddBlockPicker position={0} onPick={onPick} onClose={onClose} />)
    fireEvent(
      screen.getByRole('dialog'),
      new Event('cancel', { bubbles: false, cancelable: true }),
    )
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onPick).not.toHaveBeenCalled()
  })
})
