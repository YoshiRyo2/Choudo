// @vitest-environment jsdom
import '../test/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { BodyInput } from '@choudo/core/domain/body';
import { BodyScreen } from './BodyScreen';

const WOMENS: BodyInput = { heightCm: 165, weightKg: 60, bodyType: 'womens' };
const MENS: BodyInput = { heightCm: 176, weightKg: 80, bodyType: 'mens' };

function open(initial: BodyInput | null) {
  const onDone = vi.fn();
  const onCancel = vi.fn();
  render(<BodyScreen initial={initial} hasBrandFeed units="metric" onDone={onDone} onCancel={initial ? onCancel : undefined} />);
  return { onDone, onCancel };
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent;
const field = (name: RegExp) => screen.queryByRole('textbox', { name });

describe('first run', () => {
  it('says what the app does, with a "?" hang tag only for looks', () => {
    open(null);
    expect(title()).toBe('Clothes from every brand, in your size.');
    expect(screen.getByRole('button', { name: 'Show me clothes that fit' })).toBeTruthy();
    expect(screen.getByText('?').closest('[aria-hidden="true"]')!.textContent).toBe('? your size');
  });
});

describe('editing', () => {
  it('is Your size, with Save and Cancel and no hang tag', () => {
    const { onCancel } = open(WOMENS);
    expect(title()).toBe('Your size');
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.queryByText('?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it('draws no mannequin', () => {
    open(WOMENS);
    expect(screen.queryByRole('figure')).toBeNull();
    expect(screen.queryByLabelText(/^Mannequin preview/)).toBeNull();
  });
});

describe('a women’s body', () => {
  it('asks for bust, waist and hips up front', () => {
    open(WOMENS);
    expect(screen.getByRole('heading', { level: 2, name: 'Bust, waist and hips' })).toBeTruthy();
    expect([field(/^Full bust/), field(/^Waist/), field(/^Hips/)]).not.toContain(null);
  });

  it('keeps inseam and bra size under More measurements', () => {
    open(WOMENS);
    expect([field(/^Inseam/), field(/^Bra size/)]).toEqual([null, null]);
    fireEvent.click(screen.getByRole('button', { name: 'More measurements (inseam, bra size)' }));
    expect([field(/^Inseam/), field(/^Bra size/)]).not.toContain(null);
  });

  it.each([
    ['an inseam', { inseamCm: 76 }],
    ['a bra size', { braSize: { band: 34, cup: 'C', system: 'us' } }],
  ])('shows More measurements when %s is saved', (_, overrides) => {
    open({ ...WOMENS, overrides: overrides as BodyInput['overrides'] });
    expect(field(/^Inseam/)).not.toBeNull();
  });

  it('keeps it closed when only a bust is saved', () => {
    open({ ...WOMENS, overrides: { chestCm: 88 } });
    expect(field(/^Inseam/)).toBeNull();
  });
});

it('Save opens More measurements when a value in there is wrong', () => {
  const { onDone } = open(WOMENS);
  const more = () => screen.getByRole('button', { name: /^More measurements/ });
  fireEvent.click(more());
  fireEvent.change(field(/^Inseam/)!, { target: { value: '500' } });
  fireEvent.click(more());
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(onDone).not.toHaveBeenCalled();
  expect(field(/^Inseam/)!.getAttribute('aria-invalid')).toBe('true');
});

describe('a men’s body', () => {
  it('asks for the chest, and never for a bra size', () => {
    open(MENS);
    expect(screen.getByRole('heading', { level: 2, name: 'Chest, waist and hips' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'More measurements (inseam)' }));
    expect(field(/^Inseam/)).not.toBeNull();
    expect(screen.queryByText(/bra size/i)).toBeNull();
  });
});

describe('the estimates in the boxes', () => {
  const marked = (name: RegExp) => field(name)!.closest('.number-input__box')!.textContent!.includes('est.');

  it('are marked until you type your own number, and again once you clear it', () => {
    open(WOMENS);
    expect([marked(/^Full bust/), marked(/^Waist/), marked(/^Hips/)]).toEqual([true, true, true]);
    fireEvent.change(field(/^Full bust/)!, { target: { value: '91' } });
    expect([marked(/^Full bust/), marked(/^Waist/)]).toEqual([false, true]);
    fireEvent.change(field(/^Full bust/)!, { target: { value: '' } });
    expect(marked(/^Full bust/)).toBe(true);
  });

  it('are read out with their unit', () => {
    open(WOMENS);
    const bust = field(/^Full bust/)!.getAttribute('placeholder');
    const description = `Our estimate: ${bust} cm. Leave blank to use it.`;
    expect(screen.getByRole('textbox', { name: /^Full bust/, description })).toBeTruthy();
  });

  it('aren’t there before height and weight are', () => {
    open(null);
    expect(screen.queryByText('est.')).toBeNull();
    expect(screen.queryByText(/^Our estimate/)).toBeNull();
  });

  it('are marked on a men’s chest too', () => {
    open(MENS);
    expect(marked(/^Chest/)).toBe(true);
  });
});
