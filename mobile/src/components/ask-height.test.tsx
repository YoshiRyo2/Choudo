import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Pressable, Text, View, type ViewInstance } from 'react-native';
import { modelNeeds, tellSize, type BodyRecord, type WornSize } from '@choudo/core/domain/sizes';
import { feetInchesToCm, lbToKg } from '@choudo/core/domain/units';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { done, field, forgetField, leave, next, text, type, wait } from '@/tests/typing';

import { AskHeight } from './ask-height';
import { KeypadHost } from './keypad';

const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const HER: BodyRecord = { bodyType: 'womens', overrides: { inseamCm: 80.3 }, worn: [ED_TOP] };
const HIM: BodyRecord = { bodyType: 'mens', overrides: { chestCm: 100 } };
const ALO: WornSize = { shop: 'alo', kind: 'top', size: 'S', fit: 'right' };
const FIVE_FIVE = feetInchesToCm(5, 5);
const [FEET, INCHES, POUNDS, CM, KG] = ['Feet', 'Inches', 'Pounds', 'Height, centimetres', 'Weight, kilograms'] as const;

let saved: BodyRecord[];
let current: BodyRecord;
let change: (to: Partial<{ record: BodyRecord; units: UnitSystem; on: boolean }>) => Promise<void>;

/** A screen that asks, with what stands under the question once it's answered. */
function Page({ start, inUnits }: { start: BodyRecord; inUnits: UnitSystem }) {
  const [at, setAt] = useState({ record: start, units: inUnits, on: true });
  const answer = useRef<ViewInstance>(null);
  current = at.record;
  change = (to) => act(() => setAt((now) => ({ ...now, ...to })));
  const needs = modelNeeds(at.record);
  return (
    <KeypadHost>
      {at.on && (
        <AskHeight
          needs={needs}
          record={at.record}
          units={at.units}
          answer={answer}
          onChange={(record) => {
            saved.push(record);
            setAt((now) => ({ ...now, record }));
          }}
        />
      )}
      {!needs && (
        <View ref={answer}>
          <Text>The answer</Text>
        </View>
      )}
      <Pressable testID="elsewhere">
        <Text>Elsewhere</Text>
      </Pressable>
    </KeypadHost>
  );
}
const show = (start: BodyRecord = HER, inUnits: UnitSystem = 'imperial') => render(<Page start={start} inUnits={inUnits} />);
const question = () => screen.queryByRole('header', { name: 'How tall are you?' });
const fields = () => [FEET, INCHES, POUNDS, CM, KG].filter((name) => screen.queryByLabelText(name));

beforeEach(() => {
  jest.useFakeTimers();
  saved = [];
  forgetField();
});
afterEach(() => jest.useRealTimers());

describe('what it asks', () => {
  test('a height alone, in her units', async () => {
    await show();
    expect(question()).toBeTruthy();
    expect(fields()).toEqual([FEET, INCHES]);
    await change({ units: 'metric' });
    expect(fields()).toEqual([CM]);
  });

  test.each([
    ['a men’s record', HIM],
    ['a bra size only', { bodyType: 'womens', overrides: { braSize: { band: 34, cup: 'C', system: 'us' } } } as BodyRecord],
  ])('%s: the weight too', async (_, record) => {
    await show(record);
    expect(fields()).toEqual([FEET, INCHES, POUNDS]);
  });

  test('nothing once there’s enough', async () => {
    await show({ ...HER, heightCm: 165 });
    expect(question()).toBeNull();
  });
});

describe('typing', () => {
  test('counts once she stops, and changes nothing else; the question stays while she’s in it', async () => {
    await show();
    await type(FEET, '5');
    await wait(5000);
    expect(saved).toEqual([]);
    await type(INCHES, '5');
    await wait(699);
    expect(saved).toEqual([]);
    await wait(1);
    expect(saved).toEqual([{ ...HER, heightCm: FIVE_FIVE }]);
    expect(screen.getByText('The answer')).toBeTruthy();
    expect(question()).toBeTruthy();
    // 5 ft 1, then 5 ft 11.
    await type(INCHES, '11');
    await wait(700);
    expect(current.heightCm).toBe(feetInchesToCm(5, 11));
  });

  test('a wrong number is never saved: said once she leaves the field, and the question stays', async () => {
    await show(HER, 'metric');
    await type(CM, '16');
    await wait(5000);
    expect(screen.queryByText('Height should be 120–230 cm.')).toBeNull();
    await leave();
    expect(saved).toEqual([]);
    expect(screen.getByText('Height should be 120–230 cm.')).toBeTruthy();
    expect(field(CM).props.accessibilityHint).toBe('Height should be 120–230 cm.');
    expect(text(CM)).toBe('16');
  });

  test('a pause’s number that turned out wrong goes when she leaves', async () => {
    await show(HER, 'metric');
    await type(CM, '165');
    await wait(700);
    await type(CM, '1655');
    await wait(5000);
    expect(current.heightCm).toBe(165);
    await leave();
    expect(current).toEqual(HER);
    expect(text(CM)).toBe('1655');
  });

  test('an emptied field counts only once she leaves', async () => {
    await show(HER, 'metric');
    await type(CM, '165');
    await wait(700);
    await type(CM, '');
    await wait(5000);
    expect(current.heightCm).toBe(165);
    await leave();
    expect(current).toEqual(HER);
    expect(question()).toBeTruthy();
  });

  test('keeps what else was told meanwhile, and never rewrites a number she didn’t type', async () => {
    await show({ ...HIM, weightKg: 70.123 });
    await type(FEET, '5');
    await change({ record: tellSize(current, ALO) });
    await type(INCHES, '9');
    await wait(700);
    expect(current).toEqual({ ...tellSize(HIM, ALO), weightKg: 70.123, heightCm: feetInchesToCm(5, 9) });
  });
});

describe('leaving', () => {
  test('saves at once and closes', async () => {
    await show();
    await type(FEET, '5');
    await type(INCHES, '5');
    await leave();
    expect(current.heightCm).toBe(FIVE_FIVE);
    expect(question()).toBeNull();
  });

  test('back to a field to correct it: the question stays, though the phone leaves one before it enters the other', async () => {
    await show();
    await type(FEET, '5');
    await type(INCHES, '5');
    await wait(700);
    await fireEvent(field(INCHES), 'blur');
    await wait(30);
    await fireEvent(field(FEET), 'focus');
    await wait(1000);
    expect(question()).toBeTruthy();
  });

  test('nothing moves until the finger is up', async () => {
    await show(HER, 'metric');
    await type(CM, '165');
    const elsewhere = screen.getByTestId('elsewhere');
    await fireEvent(elsewhere, 'touchStart', {});
    await wait(5000);
    await leave();
    expect([saved, question() !== null]).toEqual([[], true]);
    await fireEvent(elsewhere, 'touchEnd', {});
    await wait(0);
    expect([saved.length, question()]).toEqual([1, null]);
  });

  test('the screen closing saves a good number, never a wrong one', async () => {
    await show(HER, 'metric');
    await type(CM, '165');
    await change({ on: false });
    expect(current).toEqual({ ...HER, heightCm: 165 });
    forgetField();
    await show(HER, 'metric');
    await type(CM, '16');
    await change({ on: false });
    expect(current).toEqual(HER);
  });

  test('feet with no inches is half a height: not saved, and still there', async () => {
    await show();
    await type(FEET, '5');
    await leave();
    expect(saved).toEqual([]);
    expect(text(FEET)).toBe('5');
  });

  test('one of two: saved, and the rest stays as typed', async () => {
    await show(HIM);
    await type(FEET, '5');
    await type(POUNDS, '150');
    await leave();
    expect(current).toEqual({ ...HIM, weightKg: lbToKg(150) });
    expect([text(FEET), text(POUNDS)]).toEqual(['5', '150']);
  });
});

describe('Done', () => {
  test('saves, closes, and VoiceOver goes on to the answer', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    await show();
    await type(FEET, '5');
    await type(INCHES, '5');
    await done();
    expect(saved).toEqual([{ ...HER, heightCm: FIVE_FIVE }]);
    expect(question()).toBeNull();
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith(expect.anything(), 'focus');
    focus.mockRestore();
  });

  test('in the blank Inches is 5 ft sharp', async () => {
    await show();
    await type(FEET, '5');
    await next('inches', INCHES);
    await done();
    expect(current.heightCm).toBe(feetInchesToCm(5, 0));
    expect(question()).toBeNull();
  });

  test('in Feet goes on to the Inches she hasn’t said', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    await show();
    await type(FEET, '5');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(dismiss).not.toHaveBeenCalled();
    await type(INCHES, '5');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(current.heightCm).toBe(FIVE_FIVE);
    dismiss.mockRestore();
  });

  test('in Feet isn’t a height: she hasn’t said the inches', async () => {
    await show();
    await type(FEET, '5');
    await done();
    expect(saved).toEqual([]);
    expect(question()).toBeTruthy();
  });

  test('on a wrong number says why, and the question stays', async () => {
    await show();
    await type(FEET, '9');
    await done();
    expect(saved).toEqual([]);
    expect(screen.getByText('Height should be 47–91 in total.')).toBeTruthy();
    expect(question()).toBeTruthy();
  });

  test('with a weight still to give: the question stays', async () => {
    await show(HIM, 'metric');
    await type(CM, '180');
    await done();
    expect(current).toEqual({ ...HIM, heightCm: 180 });
    expect(fields()).toEqual([CM, KG]);
  });
});

describe('Next', () => {
  test('from the blank Inches says there are none: 5 ft sharp with the weight', async () => {
    await show(HIM);
    await type(FEET, '5');
    await next('inches', INCHES);
    await next('pounds', POUNDS);
    await type(POUNDS, '130');
    await leave();
    expect(current).toEqual({ ...HIM, heightCm: feetInchesToCm(5, 0), weightKg: lbToKg(130) });
    expect(question()).toBeNull();
  });

  test('until the height is edited again: then it’s half a height as before', async () => {
    await show(HIM);
    await type(FEET, '5');
    await next('inches', INCHES);
    await next('pounds', POUNDS);
    await type(FEET, '6');
    await type(POUNDS, '130');
    await leave();
    expect(current).toEqual({ ...HIM, weightKg: lbToKg(130) });
    expect(question()).toBeTruthy();
  });
});

test('answered somewhere else: it’s gone, even with a wrong number typed here', async () => {
  await show(HER, 'metric');
  await type(CM, '16');
  await leave();
  await change({ record: { ...HER, heightCm: 170 } });
  expect(question()).toBeNull();
});

describe('a change of units', () => {
  const BRA: BodyRecord = { bodyType: 'womens', overrides: { braSize: { band: 34, cup: 'C', system: 'us' } } };
  const switchTo = async (units: UnitSystem) => {
    await change({ units });
    forgetField();
    await wait(5000);
  };

  test('while she’s in it: a whole height is saved as typed, and read in cm', async () => {
    await show(BRA);
    await type(FEET, '5');
    await type(INCHES, '5');
    await switchTo('metric');
    expect(current).toEqual({ ...BRA, heightCm: FIVE_FIVE });
    expect(text(CM)).toBe('165.1');
  });

  test('half typed, there and back: nothing is saved, still empty, and she can answer', async () => {
    await show(BRA);
    await type(FEET, '5');
    await switchTo('metric');
    expect(text(CM)).toBe('');
    await switchTo('imperial');
    expect([text(FEET), text(INCHES)]).toEqual(['', '']);
    expect(saved).toEqual([]);
    await type(FEET, '5');
    await type(INCHES, '5');
    await leave();
    expect(current.heightCm).toBe(FIVE_FIVE);
  });

  test('half typed over a height she gave: hers comes back, as she gave it', async () => {
    await show({ ...BRA, heightCm: 170.18 });
    await type(INCHES, '');
    await switchTo('metric');
    expect(text(CM)).toBe('170.2');
    await type(KG, '62');
    await wait(700);
    expect(current).toEqual({ ...BRA, heightCm: 170.18, weightKg: 62 });
  });

  test('a number that was only wrong for the old unit is saved, and the question closes', async () => {
    await show();
    await type(FEET, '165');
    await leave();
    expect(saved).toEqual([]);
    await switchTo('metric');
    expect(current).toEqual({ ...HER, heightCm: 165 });
    expect(question()).toBeNull();
  });
});
