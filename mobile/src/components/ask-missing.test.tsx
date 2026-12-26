import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, Text } from 'react-native';
import type { PieceKind } from '@choudo/core/domain/links';
import { missingNeed, shopBody, type BodyRecord, type WornSize } from '@choudo/core/domain/sizes';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { done, enter, field, forgetField, leave, next, text, type, wait } from '@/tests/typing';

import { AskMissing } from './ask-missing';
import { KeypadHost } from './keypad';

const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const ED_L: WornSize = { shop: 'edikted', kind: 'bottoms', size: 'L', fit: 'right' };
/** Every detail that isn't asked for here: none may change when one is answered. */
const HER: BodyRecord = { bodyType: 'womens', heightCm: 180, overrides: { inseamCm: 80.3 }, worn: [ED_TOP] };
const BUST_ONLY: BodyRecord = { bodyType: 'womens', overrides: { chestCm: 88 } };
const EDIKTED = 'What size bottoms do you wear at Edikted?';
const [WAIST, HIPS] = ['Waist, inches', 'Hips, inches'];

let saved: BodyRecord[];
let current: BodyRecord;
let change: (to: Partial<{ record: BodyRecord; units: UnitSystem; kind: PieceKind; on: boolean }>) => Promise<void>;

function Page({ start, first }: { start: BodyRecord; first: PieceKind }) {
  const [at, setAt] = useState({ record: start, units: 'imperial' as UnitSystem, kind: first, on: true });
  current = at.record;
  change = (to) => act(() => setAt((now) => ({ ...now, ...to })));
  return (
    <KeypadHost>
      {at.on && (
        <AskMissing
          kind={at.kind}
          need={missingNeed(at.kind, shopBody(at.record))}
          from="edikted"
          record={at.record}
          units={at.units}
          onChange={(record) => {
            saved.push(record);
            setAt((now) => ({ ...now, record }));
          }}>
          <Text>The answer</Text>
        </AskMissing>
      )}
      <Pressable testID="elsewhere">
        <Text>Elsewhere</Text>
      </Pressable>
    </KeypadHost>
  );
}
const open = (start: BodyRecord = HER, first: PieceKind = 'dress') => render(<Page start={start} first={first} />);
const heading = () => screen.queryByRole('header')?.props.children ?? null;
const answer = () => screen.queryByText('The answer');
const size = (name: string) => screen.getByRole('button', { name });
const hips = () => current.overrides?.hipsCm;

beforeEach(() => {
  jest.useFakeTimers();
  saved = [];
  forgetField();
});
afterEach(() => jest.useRealTimers());

test('a shop she named: her other size there, or the measurements', async () => {
  await open();
  expect(heading()).toBe(EDIKTED);
  expect(screen.getAllByRole('button')).toEqual(['XS', 'S', 'M', 'L', 'XL'].map(size));
  expect([field(WAIST), field(HIPS)].map((f) => f.props.value)).toEqual(['', '']);
  expect(answer()).toBeNull();
  await fireEvent.press(size('L'));
  expect(saved).toEqual([{ ...HER, worn: [ED_TOP, ED_L] }]);
  expect(heading()).toBeNull();
  expect(answer()).toBeTruthy();
});

test('no shop: the measurements alone, under what the piece needs', async () => {
  await open(BUST_ONLY);
  expect(heading()).toBe('Dresses need your waist or hips too.');
  expect(screen.queryByRole('button')).toBeNull();
});

test('nothing missing: the answer alone', async () => {
  await open({ ...HER, overrides: { hipsCm: 96 } });
  expect(heading()).toBeNull();
  expect(answer()).toBeTruthy();
});

test('a pause saves the number and the answer comes under the question, which goes when she leaves it', async () => {
  await open();
  await type(WAIST!, '28');
  await wait(699);
  expect(saved).toEqual([]);
  await wait(1);
  expect(saved).toEqual([{ ...HER, overrides: { inseamCm: 80.3, waistCm: expect.closeTo(71.12) } }]);
  expect([heading(), text(WAIST!), answer() !== null]).toEqual([EDIKTED, '28', true]);
  await leave();
  expect([heading(), answer() !== null]).toEqual([null, true]);
});

test('back to a field to correct it: the question stays, though the phone leaves one before it enters the other', async () => {
  await open();
  await type(WAIST!, '28');
  await wait(700);
  await fireEvent(field(WAIST!), 'blur');
  await wait(30);
  await fireEvent(field(HIPS!), 'focus');
  await wait(1000);
  expect(heading()).toBe(EDIKTED);
});

test('waist, then hips: both count, and the question stays till she’s out of it', async () => {
  await open();
  await type(WAIST!, '28');
  await next('hips', HIPS!);
  expect([heading(), answer() !== null]).toEqual([EDIKTED, true]);
  await type(HIPS!, '38.5');
  await leave();
  expect(current.overrides).toMatchObject({ waistCm: expect.closeTo(71.12), hipsCm: expect.closeTo(97.79) });
  expect(heading()).toBeNull();
});

test('an impossible number: nothing is saved, it says so once she leaves, and there’s no answer', async () => {
  await open();
  await type(WAIST!, '280');
  await wait(5000);
  expect(screen.queryByText(/^Waist should be/)).toBeNull();
  await leave();
  expect(screen.getByText(/^Waist should be .+ in\.$/)).toBeTruthy();
  expect([saved.length, heading(), answer()]).toEqual([0, EDIKTED, null]);
});

test('only the start of a number was saved, and what she left is wrong: the start goes too', async () => {
  await open();
  await type(HIPS!, '38');
  await wait(900);
  await type(HIPS!, '388');
  await leave();
  expect(current).toEqual(HER);
  expect([text(HIPS!), answer()]).toEqual(['388', null]);
});

test('one good and one wrong: the question stays with the answer under it, till a size is tapped', async () => {
  await open();
  await type(WAIST!, '28');
  await type(HIPS!, '380');
  await leave();
  expect([heading(), answer() !== null]).toEqual([EDIKTED, true]);
  await fireEvent.press(size('L'));
  expect([heading(), hips()]).toEqual([null, undefined]);
});

test('a size pressed right after typing: one record with both, and nothing moves under the press', async () => {
  await open();
  await type(WAIST!, '28');
  const large = size('L');
  await fireEvent(large, 'touchStart', {});
  await wait(2000);
  expect([saved.length, answer()]).toEqual([0, null]);
  await fireEvent(large, 'touchEnd', {});
  await fireEvent.press(large);
  await wait(0);
  expect(current).toEqual({ ...HER, overrides: { inseamCm: 80.3, waistCm: expect.closeTo(71.12) }, worn: [ED_TOP, ED_L] });
  expect(heading()).toBeNull();
});

describe('Done', () => {
  let focus: jest.SpyInstance;
  beforeEach(() => {
    focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    focus.mockClear();
  });
  afterEach(() => focus.mockRestore());

  test('goes on to the answer, VoiceOver too', async () => {
    await open();
    await type(HIPS!, '38');
    await done();
    expect([heading(), answer() !== null, focus.mock.calls.length]).toEqual([null, true, 1]);
  });

  test('on a wrong number, or none, the question stays', async () => {
    await open();
    await enter(HIPS!);
    await done();
    expect(heading()).toBe(EDIKTED);
    await type(HIPS!, '380');
    await done();
    expect(heading()).toBe(EDIKTED);
    expect(screen.getByText(/^Hips should be/)).toBeTruthy();
    expect(focus).not.toHaveBeenCalled();
  });

  test('a second thing missing: asked only once she’s done with the first', async () => {
    await open({ bodyType: 'womens' });
    await type('Bust, inches', '34');
    await wait(900);
    expect(heading()).toBe('Dresses need your bust.');
    await done();
    expect(heading()).toBe('Dresses need your waist or hips too.');
    expect(answer()).toBeNull();
    expect(focus).toHaveBeenCalledTimes(1);
  });
});

test('another kind of piece asks for itself, and an answered question doesn’t come back', async () => {
  await open();
  await type(HIPS!, '38');
  await wait(900);
  await change({ kind: 'top' });
  forgetField();
  expect([heading(), answer() !== null]).toEqual([null, true]);
  await change({ kind: 'dress' });
  expect(heading()).toBeNull();
});

test('the screen closing keeps a good number, never a wrong one', async () => {
  await open();
  await type(HIPS!, '38');
  await change({ on: false });
  expect(hips()).toBeCloseTo(96.52);
  forgetField();
  await open();
  await type(HIPS!, '3');
  await change({ on: false });
  expect(current).toEqual(HER);
});

describe('changed on another tab, with this one still there', () => {
  test('units: a number typed counts as typed, and the fields ask in the new ones', async () => {
    await open();
    await type(HIPS!, '38');
    await change({ units: 'metric' });
    forgetField();
    await wait(1);
    expect(hips()).toBeCloseTo(96.52);
    expect(heading()).toBeNull();
  });

  test('units: a wrong number stays as typed, and counts if it’s right now', async () => {
    await open();
    await type(HIPS!, '96');
    await leave();
    expect(saved).toEqual([]);
    await change({ units: 'metric' });
    await wait(1);
    expect(hips()).toBe(96);
    expect(heading()).toBeNull();
  });

  test('her sizes given there: this question is gone, even with a wrong number in it', async () => {
    await open();
    await type(HIPS!, '380');
    await leave();
    await change({ record: { ...HER, worn: [ED_TOP, ED_L] } });
    expect([heading(), answer() !== null]).toEqual([null, true]);
  });
});
