import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import type { BodyRecord, WornSize } from '@choudo/core/domain/sizes';
import { feetInchesToCm, lbToKg } from '@choudo/core/domain/units';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { done, enter, field, forgetField, leave, next, text, type, wait } from '@/tests/typing';

import { HeightPage } from './height-page';

const NEW: BodyRecord = { bodyType: 'womens' };
const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const WITH_SIZE: BodyRecord = { bodyType: 'womens', worn: [ED_TOP] };
const FIVE_FIVE = feetInchesToCm(5, 5);

const calls = { onChange: jest.fn<void, [BodyRecord]>(), onDone: jest.fn(), onMens: jest.fn(), onReference: jest.fn(), onRemove: jest.fn(), onAbout: jest.fn(), onTest: jest.fn() };
let current: BodyRecord;
let change: (to: Partial<{ record: BodyRecord; units: UnitSystem; on: boolean }>) => Promise<void>;

function Route({ start, adding, isSet, testMode }: { start: BodyRecord; adding: boolean; isSet: boolean; testMode: boolean }) {
  const [at, setAt] = useState({ record: start, units: 'imperial' as UnitSystem, on: true });
  current = at.record;
  change = (to) => act(() => setAt((now) => ({ ...now, ...to })));
  return at.on ? (
    <HeightPage
      record={at.record}
      units={at.units}
      adding={adding}
      onChange={(record) => {
        calls.onChange(record);
        setAt((now) => ({ ...now, record }));
      }}
      onUnitsChange={(units) => setAt((now) => ({ ...now, units }))}
      onDone={calls.onDone}
      onMens={calls.onMens}
      extras={{
        reference: { line: 'None yet.', isSet, onChange: calls.onReference, onRemove: calls.onRemove },
        onAbout: calls.onAbout,
        testMode: testMode ? { on: false, onChange: calls.onTest } : undefined,
      }}
    />
  ) : null;
}
const open = (start: BodyRecord = NEW, { adding = false, isSet = false, testMode = false } = {}) =>
  render(<Route start={start} adding={adding} isSet={isSet} testMode={testMode} />);
const button = (name: string) => screen.queryByRole('button', { name });
const FIELDS = ['Feet', 'Inches', 'Pounds', 'Bra size', 'Inseam, inches'];
const fields = () => FIELDS.filter((name) => screen.queryByLabelText(name));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  forgetField();
});
afterEach(() => jest.useRealTimers());

describe('from the first look', () => {
  test('height and weight only, ready to type in, and sizes once there’s enough for one', async () => {
    await open();
    expect(screen.getByRole('header', { name: 'Use your height and weight.' })).toBeTruthy();
    expect(fields()).toEqual(['Feet', 'Inches', 'Pounds']);
    expect(field('Feet').props.autoFocus).toBe(true);
    for (const later of ['Your fit reference', 'About Choudo', 'Cup letters']) expect(screen.queryByText(later)).toBeNull();
    expect(screen.getByText('Stays on this device.')).toBeTruthy();
    await type('Feet', '5');
    await next('inches', 'Inches');
    await type('Inches', '5');
    expect(button('See my sizes')).toBeNull();
    await next('pounds', 'Pounds');
    expect(screen.queryByText(/^Next/)).toBeNull();
    await type('Pounds', '143');
    expect(current).toEqual({ ...NEW, heightCm: FIVE_FIVE, weightKg: lbToKg(143) });
    await fireEvent.press(button('See my sizes')!);
    expect(calls.onDone).toHaveBeenCalledTimes(1);
  });

  test('men’s clothes from here', async () => {
    await open();
    await fireEvent.press(button('Shop men’s clothes')!);
    expect(calls.onMens).toHaveBeenCalledTimes(1);
  });
});

describe('what’s kept', () => {
  test('a good height alone; never 9 feet', async () => {
    await open();
    await type('Feet', '9');
    await leave();
    expect(calls.onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Height should be 47–91 in total.')).toBeTruthy();
    expect(screen.queryByText('Stays on this device.')).toBeNull();
    await type('Feet', '5');
    await type('Inches', '5');
    expect(current).toEqual({ ...NEW, heightCm: FIVE_FIVE });
  });

  test('going back with a field emptied: that number is out', async () => {
    await open({ ...WITH_SIZE, heightCm: FIVE_FIVE, weightKg: 60 });
    await type('Pounds', '');
    expect(calls.onChange).not.toHaveBeenCalled();
    await change({ on: false });
    expect(calls.onChange.mock.lastCall![0]).toEqual({ ...WITH_SIZE, heightCm: FIVE_FIVE });
  });

  test('going back with half a height, or a wrong number: what there was stays', async () => {
    await open({ ...NEW, heightCm: 170.18, weightKg: 60 });
    await type('Inches', '');
    await type('Pounds', '9');
    await change({ on: false });
    expect(calls.onChange).not.toHaveBeenCalled();
  });

  test('“See my sizes” with a wrong number says so and stays; with blank inches it’s feet sharp', async () => {
    await open({ ...NEW, heightCm: FIVE_FIVE, weightKg: 65 });
    await type('Pounds', '9');
    await fireEvent.press(button('See my sizes')!);
    expect(calls.onDone).not.toHaveBeenCalled();
    expect(screen.getByText('Weight should be 66–551 lb.')).toBeTruthy();
    await type('Pounds', '143');
    await type('Inches', '');
    await fireEvent.press(button('See my sizes')!);
    expect(calls.onDone).toHaveBeenCalledTimes(1);
    expect(current.heightCm).toBe(feetInchesToCm(5, 0));
  });

  test('Done in the blank Inches is feet sharp too', async () => {
    await open(WITH_SIZE, { adding: true });
    await type('Feet', '5');
    await next('inches', 'Inches');
    await done();
    expect(current).toEqual({ ...WITH_SIZE, heightCm: feetInchesToCm(5, 0) });
  });
});

describe('with sizes', () => {
  test('bra size, inseam and the rest too, and no field in hand', async () => {
    await open(WITH_SIZE, { adding: true, testMode: true });
    expect(screen.getByRole('header', { name: 'Add height, weight or bra size.' })).toBeTruthy();
    expect(fields()).toEqual(FIELDS);
    expect(field('Feet').props.autoFocus).toBeFalsy();
    expect(screen.getByText('Inseam is from crotch to floor, no shoes.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Your fit reference' })).toBeTruthy();
    expect(button('Remove')).toBeNull();
    await fireEvent.press(button('Add a tee you like')!);
    await fireEvent.press(button('About Choudo')!);
    await fireEvent(screen.getByRole('switch'), 'valueChange', true);
    expect([calls.onReference, calls.onAbout, calls.onTest].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
  });

  test('a fit reference she has can be changed or removed; Test mode isn’t there without its switch', async () => {
    await open(WITH_SIZE, { adding: true, isSet: true });
    expect(button('Change')).toBeTruthy();
    await fireEvent.press(button('Remove')!);
    expect(calls.onRemove).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('switch')).toBeNull();
  });

  test('keeps the sizes she wears with what she adds', async () => {
    await open(WITH_SIZE, { adding: true });
    await enter('Pounds');
    await next('bra size', 'Bra size');
    await type('Bra size', '34DD');
    await fireEvent.press(screen.getByText('UK'));
    await type('Inseam, inches', '30');
    await leave();
    expect(current).toEqual({ ...WITH_SIZE, overrides: { braSize: { band: 34, cup: 'DD', system: 'uk' }, inseamCm: 76.2 } });
  });

  test('units change here: a number meant as cm counts, and nothing is saved by looking', async () => {
    await open({ ...WITH_SIZE, heightCm: 164.3 }, { adding: true });
    await fireEvent.press(screen.getByText('cm, kg'));
    await wait(1000);
    expect(text('Height, centimetres')).toBe('164.3');
    expect(calls.onChange).not.toHaveBeenCalled();
  });
});

test('units changed on the fit reference, over this page: its numbers in the new ones', async () => {
  await open({ ...WITH_SIZE, heightCm: 165 }, { adding: true });
  await change({ units: 'metric' });
  expect(text('Height, centimetres')).toBe('165');
  expect(calls.onChange).not.toHaveBeenCalled();
});
