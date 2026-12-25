// @vitest-environment jsdom
import '../test/dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceKind } from '@choudo/core/domain/links';
import type { BodyRecord, Need, WornSize } from '@choudo/core/domain/sizes';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import { AskMissing } from './AskMissing';

vi.mock('../analytics', () => ({ track: vi.fn() }));

const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
/** Every detail that isn't asked for here: none may change when one is answered. */
const HER: BodyRecord = { bodyType: 'womens', heightCm: 180, overrides: { inseamCm: 80.3 }, worn: [ED_TOP] };
const BUST_ONLY: BodyRecord = { bodyType: 'womens', overrides: { chestCm: 88 } };

function show(record: BodyRecord = HER, { kind = 'dress', need = 'waist-or-hips', units = 'imperial' }: { kind?: PieceKind; need?: Need; units?: UnitSystem } = {}) {
  const onChange = vi.fn();
  const view = render(<AskMissing kind={kind} need={need} record={record} units={units} onChange={onChange} />);
  return { onChange, ...view };
}
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(track).mockClear();
});
afterEach(() => vi.useRealTimers());

describe('a shop she named', () => {
  it('asks for her other size there, with the measurements as the other way to answer', () => {
    show();
    const ask = within(screen.getByRole('group', { name: 'What size bottoms do you wear at Edikted?' }));
    expect(ask.getAllByRole('button').map((b) => b.textContent)).toEqual(['XS', 'S', 'M', 'L', 'XL']);
    expect(screen.getAllByRole('textbox').map((input) => (input as HTMLInputElement).labels![0]!.textContent)).toEqual(['Waist, in', 'Hips, in']);
  });

  it('a tapped size is saved as just right, next to everything else', () => {
    const { onChange } = show();
    fireEvent.click(screen.getByRole('button', { name: 'L' }));
    expect(onChange.mock.calls).toEqual([[{ ...HER, worn: [ED_TOP, { shop: 'edikted', kind: 'bottoms', size: 'L', fit: 'right' }] }]]);
    expect(vi.mocked(track).mock.calls).toEqual([['worn-size-added']]);
  });

  it('a top asks for a top size and a bust', () => {
    show({ bodyType: 'womens', worn: [{ ...ED_TOP, kind: 'bottoms' }] }, { kind: 'top', need: 'bust' });
    expect(screen.getByRole('group', { name: 'What size top do you wear at Edikted?' })).toBeTruthy();
    expect(screen.getAllByRole('textbox')).toEqual([field('Bust, in')]);
  });
});

it('no shop: the measurements alone, under what the piece needs', () => {
  show(BUST_ONLY);
  expect(screen.getByRole('group', { name: 'Dresses need your waist or hips too.' })).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
  expect(field('Waist, in').value).toBe('');
});

describe('typing a measurement', () => {
  it('counts 700 ms after she stops, and changes nothing else', () => {
    const { onChange } = show();
    type('Waist, in', '2');
    wait(400);
    type('Waist, in', '28');
    wait(699);
    expect(onChange).not.toHaveBeenCalled();
    wait(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    const saved = onChange.mock.calls[0]![0] as BodyRecord;
    expect(saved).toEqual({ ...HER, overrides: { inseamCm: 80.3, waistCm: expect.closeTo(71.12) } });
    expect(vi.mocked(track).mock.calls).toEqual([['measurement-typed']]);
  });

  it.each([
    ['leaving the field', () => fireEvent.blur(field('Hips, cm'))],
    ['Enter', () => fireEvent.keyDown(field('Hips, cm'), { key: 'Enter' })],
  ])('counts at once on %s, and only once', (_, leave) => {
    const { onChange } = show(BUST_ONLY, { units: 'metric' });
    type('Hips, cm', '101');
    leave();
    wait(2000);
    expect(onChange.mock.calls).toEqual([[{ bodyType: 'womens', overrides: { chestCm: 88, hipsCm: 101 } }]]);
  });

  it('an impossible number: says so once she leaves, saves nothing, and stops saying so when it’s right', () => {
    const { onChange } = show();
    type('Waist, in', '280');
    wait(2000);
    expect(field('Waist, in').getAttribute('aria-invalid')).toBeNull();
    fireEvent.blur(field('Waist, in'));
    expect(field('Waist, in').getAttribute('aria-invalid')).toBe('true');
    const message = document.getElementById(field('Waist, in').getAttribute('aria-describedby')!)!;
    expect(message.textContent).toMatch(/^Waist should be .+ in\.$/);
    expect(onChange).not.toHaveBeenCalled();
    type('Waist, in', '28');
    expect(field('Waist, in').getAttribute('aria-invalid')).toBeNull();
  });

  it('nothing typed, or typed and emptied again, saves nothing', () => {
    const { onChange } = show();
    fireEvent.blur(field('Waist, in'));
    type('Hips, in', '39');
    type('Hips, in', '');
    fireEvent.blur(field('Hips, in'));
    wait(2000);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a saved number she empties goes, but only once she leaves the field', () => {
    const { onChange, rerender } = show(BUST_ONLY, { units: 'metric' });
    type('Hips, cm', '101');
    fireEvent.blur(field('Hips, cm'));
    const saved = onChange.mock.calls[0]![0] as BodyRecord;
    rerender(<AskMissing kind="dress" need="waist-or-hips" record={saved} units="metric" onChange={onChange} />);
    type('Hips, cm', '');
    wait(2000);
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.blur(field('Hips, cm'));
    expect(onChange.mock.calls[1]).toEqual([BUST_ONLY]);
  });

  it('nothing is saved after it’s gone', () => {
    const { onChange, unmount } = show();
    type('Waist, in', '28');
    unmount();
    wait(2000);
    expect(onChange).not.toHaveBeenCalled();
  });
});
