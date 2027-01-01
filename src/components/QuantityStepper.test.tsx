import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { QuantityStepper } from '@/components/QuantityStepper'

/** Renders a stepper that keeps its value, as the cart and the product page do, and reports each change. */
function renderStepper(start: number, min = 1) {
  const onChange = vi.fn()
  function Stepper() {
    const [value, setValue] = useState(start)
    const change = (qty: number) => {
      onChange(qty)
      setValue(Math.min(50, qty))
    }
    return <QuantityStepper value={value} min={min} max={50} onChange={change} label="Số lượng" />
  }
  render(<Stepper />)
  return onChange
}

const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Số lượng' })
const type = (text: string) => fireEvent.change(field(), { target: { value: text } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('typing in a QuantityStepper', () => {
  it('asks phones for the number keypad and takes digits only (R2)', () => {
    renderStepper(1)
    expect(field().inputMode).toBe('numeric')
    type('23')
    for (const text of ['23a', '-23', '2,3', '2.3', '2e3', ' 23']) {
      type(text)
      expect(field().value).toBe('23')
    }
  })

  it('changes nothing while typing, and once on Enter, which a later blur does not repeat (R3)', () => {
    const onChange = renderStepper(1)
    type('2')
    type('23')
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.keyDown(field(), { key: 'Enter' })
    fireEvent.blur(field())
    expect(onChange.mock.calls).toEqual([[23]])
    expect(field().value).toBe('23')
  })

  it('changes once on leaving the field (R3)', () => {
    const onChange = renderStepper(1)
    type('23')
    fireEvent.blur(field())
    expect(onChange.mock.calls).toEqual([[23]])
  })

  it('shows the lowered number when the one typed was too high, and − takes one off that (R5)', () => {
    const onChange = renderStepper(1)
    type('200')
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(field().value).toBe('50')
    press('Giảm số lượng')
    expect(onChange).toHaveBeenLastCalledWith(49)
  })

  it('stops − at the lowest quantity (R5)', () => {
    const onChange = renderStepper(1)
    press('Giảm số lượng')
    expect(onChange).not.toHaveBeenCalled()
    expect(field().value).toBe('1')
  })

  it.each([
    ['empty', '', 1],
    ['0 where 1 is the lowest', '0', 1],
    ['empty where 0 is allowed', '', 0],
  ])('goes back to the number it had when left %s (R6)', (_, text, min) => {
    const onChange = renderStepper(4, min)
    type(text)
    fireEvent.blur(field())
    expect(onChange).not.toHaveBeenCalled()
    expect(field().value).toBe('4')
  })

  it('passes on a 0 where 0 is allowed (R6)', () => {
    const onChange = renderStepper(4, 0)
    type('0')
    fireEvent.keyDown(field(), { key: 'Enter' })
    expect(onChange.mock.calls).toEqual([[0]])
  })

  it('drops what was typed on Escape (R8)', () => {
    const onChange = renderStepper(1)
    type('23')
    fireEvent.keyDown(field(), { key: 'Escape' })
    fireEvent.blur(field())
    expect(onChange).not.toHaveBeenCalled()
    expect(field().value).toBe('1')
  })
})
