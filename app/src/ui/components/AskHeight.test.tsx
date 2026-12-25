// @vitest-environment jsdom
import '../test/dom';
import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { modelNeeds, tellSize, type BodyRecord, type WornSize } from '@choudo/core/domain/sizes';
import { feetInchesToCm, lbToKg } from '@choudo/core/domain/units';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { AskHeight } from './AskHeight';

const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const HER: BodyRecord = { bodyType: 'womens', overrides: { inseamCm: 80.3 }, worn: [ED_TOP] };
const HIM: BodyRecord = { bodyType: 'mens', overrides: { chestCm: 100 } };

let saved: BodyRecord[];
let current: BodyRecord;

/** A screen that asks, with what stands under the question once it's answered. */
function Screen({ start, units }: { start: BodyRecord; units: UnitSystem }) {
  const [record, setRecord] = useState(start);
  const [on, setOn] = useState(true);
  current = record;
  const needs = modelNeeds(record);
  const change = (next: BodyRecord) => {
    saved.push(next);
    setRecord(next);
  };
  return (
    <main>
      {on && <AskHeight needs={needs} record={record} units={units} onChange={change} />}
      {!needs && (
        <div data-answer tabIndex={-1}>
          The answer
        </div>
      )}
      <button type="button">Elsewhere</button>
      <button type="button" onClick={() => setOn(false)}>
        Go
      </button>
      <button type="button" onClick={() => setRecord(tellSize(record, { shop: 'alo', kind: 'top', size: 'S', fit: 'right' }))}>
        Tell Alo
      </button>
      <button type="button" onClick={() => setRecord({ ...record, heightCm: 170 })}>
        Told elsewhere
      </button>
    </main>
  );
}

function show(start: BodyRecord = HER, units: UnitSystem = 'imperial') {
  const view = render(<Screen start={start} units={units} />);
  return { inUnits: (to: UnitSystem) => view.rerender(<Screen start={start} units={to} />) };
}
const question = () => screen.queryByRole('form', { name: 'How tall are you?' });
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const fields = () => screen.queryAllByRole('textbox').map((input) => (input as HTMLInputElement).labels![0]!.textContent);
const button = (name: string) => screen.getByRole('button', { name });
const type = (name: string, value: string) => {
  act(() => field(name).focus());
  wait(0);
  fireEvent.change(field(name), { target: { value } });
};
const enter = () => fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
/** A real press: the mouse goes down, focus moves, it comes up, then the click. */
const press = (el: HTMLElement) => {
  fireEvent.mouseDown(el);
  act(() => el.focus());
  fireEvent.mouseUp(el);
  fireEvent.click(el);
  wait(0);
};
const FIVE_FIVE = feetInchesToCm(5, 5);

beforeEach(() => {
  vi.useFakeTimers();
  saved = [];
});
afterEach(() => vi.useRealTimers());

describe('what it asks', () => {
  it('a height alone, in her units', () => {
    const { inUnits } = show();
    expect(question()).toBeTruthy();
    expect(fields()).toEqual(['Feet', 'Inches']);
    inUnits('metric');
    expect(fields()).toEqual(['Height, cm']);
  });

  it.each([
    ['a men’s record', HIM],
    ['a bra size only', { bodyType: 'womens', overrides: { braSize: { band: 34, cup: 'C', system: 'us' } } } as BodyRecord],
  ])('%s: the weight too', (_, record) => {
    show(record);
    expect(question()).toBeTruthy();
    expect(fields()).toEqual(['Feet', 'Inches', 'Pounds']);
  });

  it('nothing once there’s enough', () => {
    show({ ...HER, heightCm: 165 });
    expect(question()).toBeNull();
  });
});

describe('typing', () => {
  it('counts once she stops, and changes nothing else; the question stays while she’s in it', () => {
    show();
    type('Feet', '5');
    wait(5000);
    expect(saved).toEqual([]);
    type('Inches', '5');
    wait(699);
    expect(saved).toEqual([]);
    wait(1);
    expect(saved).toEqual([{ ...HER, heightCm: FIVE_FIVE }]);
    expect(screen.getByText('The answer')).toBeTruthy();
    expect(document.activeElement).toBe(field('Inches'));
    // 5 ft 1, then 5 ft 11.
    type('Inches', '11');
    wait(700);
    expect(current.heightCm).toBe(feetInchesToCm(5, 11));
  });

  it('a wrong number is never saved: said once she leaves the field, and the question stays', () => {
    show(HER, 'metric');
    type('Height, cm', '16');
    wait(5000);
    expect(field('Height, cm').getAttribute('aria-invalid')).toBeNull();
    press(button('Elsewhere'));
    expect(saved).toEqual([]);
    expect(screen.getByText('Height should be 120–230 cm.')).toBeTruthy();
    expect(field('Height, cm').getAttribute('aria-invalid')).toBe('true');
    expect(field('Height, cm').value).toBe('16');
  });

  it('a pause’s number that turned out wrong goes when she leaves', () => {
    show(HER, 'metric');
    type('Height, cm', '165');
    wait(700);
    type('Height, cm', '1655');
    wait(5000);
    expect(current.heightCm).toBe(165);
    press(button('Elsewhere'));
    expect(current).toEqual(HER);
    expect(field('Height, cm').value).toBe('1655');
  });

  it('an emptied field counts only once she leaves', () => {
    show(HER, 'metric');
    type('Height, cm', '165');
    wait(700);
    type('Height, cm', '');
    wait(5000);
    expect(current.heightCm).toBe(165);
    press(button('Elsewhere'));
    expect(current).toEqual(HER);
    expect(question()).toBeTruthy();
  });

  it('keeps what else was told meanwhile', () => {
    show();
    type('Feet', '5');
    fireEvent.click(button('Tell Alo'));
    type('Inches', '5');
    wait(700);
    expect(current).toEqual({ ...tellSize(HER, { shop: 'alo', kind: 'top', size: 'S', fit: 'right' }), heightCm: FIVE_FIVE });
  });

  it('never rewrites a number she didn’t type', () => {
    show({ ...HIM, weightKg: 70.123 }, 'imperial');
    type('Feet', '5');
    type('Inches', '9');
    wait(700);
    expect(saved).toEqual([{ ...HIM, weightKg: 70.123, heightCm: feetInchesToCm(5, 9) }]);
  });
});

describe('leaving', () => {
  it('saves at once and closes; focus stays on what she pressed', () => {
    show();
    type('Feet', '5');
    type('Inches', '5');
    press(button('Elsewhere'));
    expect(current.heightCm).toBe(FIVE_FIVE);
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(button('Elsewhere'));
  });

  it('nothing moves until the press is over', () => {
    show();
    type('Feet', '5');
    type('Inches', '5');
    fireEvent.mouseDown(button('Elsewhere'));
    act(() => button('Elsewhere').focus());
    wait(5000);
    expect([saved, question() !== null]).toEqual([[], true]);
    fireEvent.mouseUp(button('Elsewhere'));
    wait(0);
    expect([saved.length, question()]).toEqual([1, null]);
  });

  it('a press that closes the screen still saves', () => {
    show();
    type('Feet', '5');
    type('Inches', '5');
    press(button('Go'));
    expect(current).toEqual({ ...HER, heightCm: FIVE_FIVE });
    expect(saved).toHaveLength(1);
  });

  it('feet with no inches is half a height: not saved, and still there', () => {
    show();
    type('Feet', '5');
    press(button('Elsewhere'));
    expect(saved).toEqual([]);
    expect(field('Feet').value).toBe('5');
  });

  it('one of two: saved, and the rest stays as typed', () => {
    show(HIM);
    type('Feet', '5');
    type('Pounds', '150');
    press(button('Elsewhere'));
    expect(current).toEqual({ ...HIM, weightKg: lbToKg(150) });
    expect([field('Feet').value, field('Pounds').value]).toEqual(['5', '150']);
  });

  it('going to another app isn’t leaving', () => {
    show();
    type('Feet', '5');
    type('Inches', '5');
    fireEvent.blur(field('Inches'));
    wait(0);
    expect(question()).toBeTruthy();
  });
});

describe('Enter', () => {
  it('saves, closes and goes on to the answer', () => {
    show();
    type('Feet', '5');
    type('Inches', '5');
    enter();
    expect(current.heightCm).toBe(FIVE_FIVE);
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(screen.getByText('The answer'));
  });

  it('in Feet goes to a blank Inches; there, none is 5 ft sharp', () => {
    show();
    type('Feet', '5');
    enter();
    expect(saved).toEqual([]);
    expect(document.activeElement).toBe(field('Inches'));
    enter();
    expect(current.heightCm).toBe(feetInchesToCm(5, 0));
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(screen.getByText('The answer'));
  });

  it('in Feet with the inches already in saves', () => {
    show();
    type('Inches', '5');
    type('Feet', '5');
    enter();
    expect(current.heightCm).toBe(FIVE_FIVE);
    expect(question()).toBeNull();
  });

  it('stays on a wrong number, and says why', () => {
    show(HER, 'metric');
    type('Height, cm', '16');
    enter();
    expect(saved).toEqual([]);
    expect(document.activeElement).toBe(field('Height, cm'));
    expect(field('Height, cm').getAttribute('aria-invalid')).toBe('true');
  });

  it('an empty field: nothing happens', () => {
    show(HER, 'metric');
    act(() => field('Height, cm').focus());
    enter();
    expect(saved).toEqual([]);
    expect(document.activeElement).toBe(field('Height, cm'));
  });

  it('goes to the next empty field while something is missing', () => {
    show(HIM);
    type('Feet', '5');
    enter();
    expect(document.activeElement).toBe(field('Inches'));
    enter();
    expect(document.activeElement).toBe(field('Pounds'));
    expect(saved).toEqual([]);
    type('Pounds', '150');
    enter();
    expect(current).toEqual({ ...HIM, heightCm: feetInchesToCm(5, 0), weightKg: lbToKg(150) });
  });

  it('in the blank Inches is remembered: leaving from Pounds saves 5 ft sharp too', () => {
    show(HIM);
    type('Feet', '5');
    enter();
    enter();
    type('Pounds', '130');
    press(button('Elsewhere'));
    expect(current).toEqual({ ...HIM, heightCm: feetInchesToCm(5, 0), weightKg: lbToKg(130) });
    expect(question()).toBeNull();
  });

  it('until the height is edited again: then it’s half a height as before', () => {
    show(HIM);
    type('Feet', '5');
    enter();
    enter();
    type('Feet', '6');
    type('Pounds', '130');
    press(button('Elsewhere'));
    expect(current).toEqual({ ...HIM, weightKg: lbToKg(130) });
    expect(question()).toBeTruthy();
  });

  it('a skipped field is gone back to', () => {
    show(HIM, 'metric');
    type('Weight, kg', '70');
    enter();
    expect(document.activeElement).toBe(field('Height, cm'));
  });
});

it('answered somewhere else: it’s gone, even with a wrong number typed here', () => {
  show(HER, 'metric');
  type('Height, cm', '16');
  press(button('Elsewhere'));
  expect(question()).toBeTruthy();
  fireEvent.click(button('Told elsewhere'));
  expect(question()).toBeNull();
});

describe('a change of units', () => {
  const BRA: BodyRecord = { bodyType: 'womens', overrides: { braSize: { band: 34, cup: 'C', system: 'us' } } };
  /** Taps the unit switch, which is outside the question. */
  const switchTo = (inUnits: (to: UnitSystem) => void, to: UnitSystem) => {
    const el = button('Elsewhere');
    fireEvent.mouseDown(el);
    act(() => el.focus());
    fireEvent.mouseUp(el);
    inUnits(to);
    wait(5000);
  };

  it.each([
    ['a height alone', HER],
    ['a height and weight', BRA],
  ])('%s, half typed: nothing is converted or saved, and the field starts empty', (_, record) => {
    const { inUnits } = show(record);
    type('Feet', '5');
    switchTo(inUnits, 'metric');
    expect(saved).toEqual([]);
    expect(field('Height, cm').value).toBe('');
    act(() => field('Height, cm').focus());
    press(button('Go'));
    expect(current).toEqual(record);
  });

  it.each([
    ['a height alone', HER],
    ['a height and weight', BRA],
  ])('%s, half typed, there and back: still empty, and she can answer', (_, record) => {
    const { inUnits } = show(record);
    type('Feet', '5');
    switchTo(inUnits, 'metric');
    switchTo(inUnits, 'imperial');
    expect([field('Feet').value, field('Inches').value]).toEqual(['', '']);
    expect(saved).toEqual([]);
    type('Feet', '5');
    type('Inches', '5');
    wait(700);
    press(button('Elsewhere'));
    expect(current.heightCm).toBe(FIVE_FIVE);
  });

  it('half typed over a height she gave, there and back: hers again', () => {
    const { inUnits } = show({ ...BRA, heightCm: 170.18 });
    type('Inches', '');
    switchTo(inUnits, 'metric');
    switchTo(inUnits, 'imperial');
    expect([field('Feet').value, field('Inches').value]).toEqual(['5', '7']);
    expect(current.heightCm).toBe(170.18);
  });

  it('half of a height a pause had saved: that goes too', () => {
    const { inUnits } = show();
    type('Feet', '5');
    type('Inches', '5');
    wait(700);
    type('Inches', '');
    switchTo(inUnits, 'metric');
    expect(current).toEqual(HER);
    expect(field('Height, cm').value).toBe('');
  });

  it('half typed over a height she gave: hers comes back, as she gave it', () => {
    const { inUnits } = show({ ...BRA, heightCm: 170.18 });
    type('Inches', '');
    switchTo(inUnits, 'metric');
    expect(field('Height, cm').value).toBe('170.2');
    type('Weight, kg', '62');
    wait(700);
    expect(current).toEqual({ ...BRA, heightCm: 170.18, weightKg: 62 });
  });

  it('a whole height is saved as typed', () => {
    const { inUnits } = show();
    type('Feet', '5');
    type('Inches', '5');
    switchTo(inUnits, 'metric');
    expect(current).toEqual({ ...HER, heightCm: FIVE_FIVE });
    expect(question()).toBeNull();
  });

  it('a number that was only wrong for the old unit is saved, and the question closes', () => {
    const { inUnits } = show();
    type('Feet', '165');
    press(button('Elsewhere'));
    expect(saved).toEqual([]);
    switchTo(inUnits, 'metric');
    expect(current).toEqual({ ...HER, heightCm: 165 });
    expect(question()).toBeNull();
  });
});

describe('a number that couldn’t be saved yet', () => {
  it('feet, left and come back to: Enter in the empty inches saves 5 ft sharp', () => {
    show();
    type('Feet', '5');
    press(button('Elsewhere'));
    expect(saved).toEqual([]);
    act(() => field('Inches').focus());
    enter();
    expect(current).toEqual({ ...HER, heightCm: feetInchesToCm(5, 0) });
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(screen.getByText('The answer'));
  });

  it('feet, left and come back to: with the inches it’s whole', () => {
    show();
    type('Feet', '5');
    press(button('Elsewhere'));
    type('Inches', '5');
    press(button('Elsewhere'));
    expect(current).toEqual({ ...HER, heightCm: FIVE_FIVE });
  });
});

describe('a press under way', () => {
  it('an error waits for it, so nothing moves under the pointer', () => {
    show(HER, 'metric');
    type('Height, cm', '16');
    fireEvent.mouseDown(button('Elsewhere'));
    act(() => button('Elsewhere').focus());
    wait(5000);
    expect(screen.queryByText('Height should be 120–230 cm.')).toBeNull();
    fireEvent.mouseUp(button('Elsewhere'));
    wait(0);
    expect(screen.getByText('Height should be 120–230 cm.')).toBeTruthy();
  });

  it('by touch it starts with the finger down, before any mouse event', () => {
    show(HER, 'metric');
    type('Height, cm', '165');
    const el = button('Elsewhere');
    fireEvent.pointerDown(el);
    wait(5000);
    expect(saved).toEqual([]);
    fireEvent.pointerUp(el);
    press(el);
    expect(current.heightCm).toBe(165);
    expect(question()).toBeNull();
  });

  it.each([
    ['a scroll', (el: Element) => fireEvent.pointerCancel(el)],
    ['a touch with no click', (el: Element) => fireEvent.pointerUp(el)],
  ])('%s ends it too', (_, end) => {
    show(HER, 'metric');
    type('Height, cm', '165');
    fireEvent.pointerDown(button('Elsewhere'));
    wait(5000);
    expect(saved).toEqual([]);
    end(button('Elsewhere'));
    wait(1000);
    expect(current.heightCm).toBe(165);
  });
});
