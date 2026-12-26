import { act, renderHook } from '@testing-library/react-native';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { feetInchesToCm } from '@choudo/core/domain/units';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';

import { useBodyForm } from './use-body-form';

const NEW: BodyRecord = { bodyType: 'womens' };

async function open(record: BodyRecord = NEW, units: UnitSystem = 'imperial') {
  const onDraft = jest.fn();
  const { result } = await renderHook(() => useBodyForm(record, units, onDraft));
  const girth = (field: 'chest' | 'waist', text: string) =>
    act(() => result.current.edit(field, { overrides: { ...result.current.form.overrides, [field]: text } }, text === ''));
  return { result, onDraft, girth };
}

test('a good number is in the record as it’s typed; a wrong one never is, and shows only once it’s left', async () => {
  const { result, onDraft, girth } = await open();
  await girth('chest', '34.5');
  expect(result.current.draft.overrides!.chestCm).toBeCloseTo(87.63);
  await girth('chest', '345');
  expect(result.current.draft.overrides!.chestCm).toBeCloseTo(87.63);
  expect(result.current.errors.chest).toBe('Bust should be 24–71 in.');
  expect(result.current.shown.chest).toBeUndefined();
  await act(() => result.current.leave('chest'));
  expect(result.current.shown.chest).toBe('Bust should be 24–71 in.');
  expect(onDraft).toHaveBeenCalledTimes(1);
});

test('an emptied field counts only once it’s left', async () => {
  const { onDraft, result, girth } = await open({ ...NEW, overrides: { waistCm: 71 } });
  await girth('waist', '');
  expect(onDraft).not.toHaveBeenCalled();
  await act(() => result.current.leave('waist'));
  expect(onDraft).toHaveBeenLastCalledWith(NEW, false);
});

test('feet with no inches aren’t a height until she’s done', async () => {
  const { result, onDraft } = await open();
  await act(() => result.current.edit('height', { heightFt: '5' }));
  await act(() => result.current.leave('height'));
  expect(onDraft).not.toHaveBeenCalled();
  let finished!: BodyRecord;
  await act(() => void (finished = result.current.finish()));
  expect(finished).toEqual({ ...NEW, heightCm: feetInchesToCm(5, 0) });
});

test('says whether height and weight are both there', async () => {
  const { result, onDraft } = await open({ ...NEW, weightKg: 60 }, 'metric');
  await act(() => result.current.edit('height', { heightCm: '165' }));
  expect(onDraft).toHaveBeenLastCalledWith({ ...NEW, weightKg: 60, heightCm: 165 }, true);
});

test('other units read the record again and save nothing', async () => {
  const { result, onDraft } = await open({ ...NEW, overrides: { chestCm: 87.63 } });
  expect(result.current.form.overrides.chest).toBe('34.5');
  await act(() => void result.current.switchTo('metric'));
  expect(result.current.form.overrides.chest).toBe('87.6');
  expect(result.current.draft.overrides!.chestCm).toBe(87.63);
  expect(onDraft).not.toHaveBeenCalled();
});

test('a number that was wrong in inches stays as typed, and counts in cm', async () => {
  const { result, girth } = await open();
  await girth('chest', '88');
  await act(() => void result.current.switchTo('metric'));
  expect(result.current.form.overrides.chest).toBe('88');
  expect(result.current.draft.overrides).toEqual({ chestCm: 88 });
});

test('check() goes to the first wrong field: the height’s own first box', async () => {
  const { result } = await open();
  const focus = { feet: jest.fn(), weight: jest.fn() };
  await act(() => {
    result.current.input('feet')({ focus: focus.feet } as never);
    result.current.input('weight')({ focus: focus.weight } as never);
  });
  expect(result.current.check()).toBe(true);
  await act(() => result.current.edit('height', { heightFt: '9' }));
  let ok!: boolean;
  await act(() => void (ok = result.current.check()));
  expect(ok).toBe(false);
  expect(focus.feet).toHaveBeenCalledTimes(1);
  expect(focus.weight).not.toHaveBeenCalled();
  expect(result.current.shown.height).toBe('Height should be 47–91 in total.');
});
