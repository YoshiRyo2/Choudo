// @vitest-environment jsdom
import '../test/dom';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { BodyRecord, WornSize } from '@choudo/core/domain/sizes';
import { feetInchesToCm, lbToKg } from '@choudo/core/domain/units';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { HeightPage } from './HeightPage';

const NEW: BodyRecord = { bodyType: 'womens' };
const ED_TOP: WornSize = { shop: 'edikted', kind: 'top', size: 'M', fit: 'right' };
const WITH_SIZE: BodyRecord = { bodyType: 'womens', worn: [ED_TOP] };

function open(record: BodyRecord = NEW, { adding = false, units = 'imperial' as UnitSystem } = {}) {
  const onChange = vi.fn<(record: BodyRecord) => void>();
  const calls = { onChange, onDone: vi.fn(), onMens: vi.fn(), onReference: vi.fn(), onAbout: vi.fn() };
  /** Keeps what the page saves, as App does. */
  function App() {
    const [kept, setKept] = useState(record);
    const [shown, setShown] = useState(units);
    return (
      <HeightPage
        record={kept}
        units={shown}
        adding={adding}
        onChange={(next) => {
          onChange(next);
          setKept(next);
        }}
        onUnitsChange={setShown}
        onDone={calls.onDone}
        onMens={calls.onMens}
        extras={{
          reference: { line: 'No fit reference yet.', isSet: false, onChange: calls.onReference, onRemove: () => {} },
          onAbout: calls.onAbout,
          testMode: { on: false, onChange: () => {} },
        }}
      />
    );
  }
  render(<App />);
  return calls;
}
const field = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name });
const fill = (name: string, value: string) => {
  fireEvent.change(field(name), { target: { value } });
  fireEvent.blur(field(name));
};
const names = () => screen.getAllByRole('textbox').map((el) => el.closest('label')!.textContent);
const buttons = () => screen.getAllByRole('button').map((b) => b.textContent);
const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const saved = (onChange: ReturnType<typeof open>['onChange']) => onChange.mock.lastCall![0];

describe('from the first look', () => {
  it('asks for height and weight only, and offers sizes once there’s enough for one', () => {
    open();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Use your height and weight.');
    expect(names()).toEqual(['Feet', 'Inches', 'Pounds']);
    expect(buttons()).toEqual(['Back', 'Shop men’s clothes']);
    expect(screen.getByText('Stays on this device.')).toBeTruthy();
    fill('Feet', '5');
    fill('Inches', '5');
    expect(screen.queryByRole('button', { name: 'See my sizes' })).toBeNull();
    fill('Pounds', '143');
    expect(buttons()).toEqual(['See my sizes', 'Back', 'Shop men’s clothes']);
    // Settled when it opened: having sizes now doesn't turn it into the longer page.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Use your height and weight.');
    expect(names()).toEqual(['Feet', 'Inches', 'Pounds']);
  });

  it('saves each good number as it’s typed, never a half-typed one', () => {
    const { onChange } = open();
    fill('Feet', '5');
    fill('Inches', '5');
    fireEvent.change(field('Pounds'), { target: { value: '14' } });
    expect(saved(onChange)).toEqual({ ...NEW, heightCm: feetInchesToCm(5, 5) });
    fireEvent.change(field('Pounds'), { target: { value: '143' } });
    expect(saved(onChange)).toEqual({ ...NEW, heightCm: feetInchesToCm(5, 5), weightKg: lbToKg(143) });
  });

  it('goes back, to men’s, or to the sizes', () => {
    const { onDone, onMens } = open({ ...NEW, heightCm: 165, weightKg: 65 });
    tap('Back');
    expect(onDone).toHaveBeenCalledTimes(1);
    tap('See my sizes');
    expect(onDone).toHaveBeenCalledTimes(2);
    tap('Shop men’s clothes');
    expect(onMens).toHaveBeenCalledOnce();
  });

  it('says what’s wrong once she leaves a field, in place of the privacy line, and “See my sizes” waits for it', () => {
    const { onDone } = open({ ...NEW, heightCm: 165, weightKg: 65 });
    fireEvent.change(field('Pounds'), { target: { value: '9' } });
    expect(screen.queryByRole('alert')).toBeNull();
    tap('See my sizes');
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Weight should be 66–551 lb.');
    expect(screen.queryByText('Stays on this device.')).toBeNull();
    expect(document.activeElement).toBe(field('Pounds'));
    fireEvent.change(field('Pounds'), { target: { value: '143' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('switches units, keeping a number typed for cm as it is', () => {
    const { onChange } = open();
    fill('Feet', '165');
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(names()).toEqual(['Height, cm', 'Weight, kg']);
    expect(field('Height, cm').value).toBe('165');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(saved(onChange)).toEqual({ ...NEW, heightCm: 165 });
  });

  it.each([
    ['hips at the most', { heightCm: 165, weightKg: 60, overrides: { hipsCm: 180 } }],
    ['a bust at the least', { heightCm: 165, weightKg: 60, overrides: { chestCm: 60 } }],
    ['a weight at the most', { heightCm: 165, weightKg: 250 }],
  ])('%s, which reads back just outside the limit in inches or pounds, doesn’t hold her up', (_, given) => {
    const { onDone, onChange } = open({ ...NEW, ...given });
    fireEvent.blur(field('Pounds'));
    tap('See my sizes');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onDone).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a good number she typed isn’t faulted after a unit switch', () => {
    const { onDone } = open({ ...NEW, heightCm: 165 }, { units: 'metric' });
    fill('Weight, kg', '250');
    fireEvent.click(screen.getByRole('radio', { name: 'ft, lb' }));
    fireEvent.blur(field('Pounds'));
    expect(screen.queryByRole('alert')).toBeNull();
    tap('See my sizes');
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('switching units or just looking never changes what’s saved', () => {
    const { onChange } = open({ ...NEW, heightCm: 164.3, weightKg: 61.7 });
    fireEvent.blur(field('Feet'));
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    fireEvent.click(screen.getByRole('radio', { name: 'ft, lb' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('from a page with sizes', () => {
  it('has the bra size, cup letters and inseam too, and the rest at the foot', () => {
    const { onReference, onAbout } = open(WITH_SIZE, { adding: true });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Add height, weight or bra size.');
    expect(names()).toEqual(['Feet', 'Inches', 'Pounds', 'Bra size', 'Inseam, in']);
    expect(screen.getByRole('group', { name: 'Cup letters' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'cm, kg' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /^Test mode/ })).toBeTruthy();
    tap('Add a tee you like');
    expect(onReference).toHaveBeenCalledOnce();
    tap('About Choudo');
    expect(onAbout).toHaveBeenCalledOnce();
  });

  it('keeps the sizes she wears with what she adds', () => {
    const { onChange } = open(WITH_SIZE, { adding: true });
    fill('Bra size', '34DD');
    fireEvent.click(screen.getByRole('radio', { name: 'UK' }));
    fill('Inseam, in', '30');
    expect(saved(onChange)).toEqual({
      ...WITH_SIZE,
      overrides: { braSize: { band: 34, cup: 'DD', system: 'uk' }, inseamCm: 76.2 },
    });
  });

  it('a height alone is fine, and an emptied field is taken out', () => {
    const { onChange } = open({ ...WITH_SIZE, weightKg: 60 }, { adding: true });
    fireEvent.change(field('Pounds'), { target: { value: '' } });
    expect(onChange).not.toHaveBeenCalled();
    // Enter goes on without leaving the field.
    fireEvent.submit(field('Pounds').form!);
    expect(saved(onChange)).toEqual(WITH_SIZE);
    fill('Feet', '5');
    fill('Inches', '4');
    expect(saved(onChange)).toEqual({ ...WITH_SIZE, heightCm: feetInchesToCm(5, 4) });
  });
});

describe('feet with no inches', () => {
  const enter = (name: string) => {
    field(name).focus();
    // A browser goes on to press the form's button, unless the key is taken.
    if (fireEvent.keyDown(field(name), { key: 'Enter' })) {
      const submit = field(name).form!.querySelector<HTMLButtonElement>('[type=submit]');
      if (submit) fireEvent.click(submit);
    }
  };

  it('aren’t saved as she types, leaves the field or goes back', () => {
    const { onChange, onDone } = open(WITH_SIZE, { adding: true });
    fill('Feet', '5');
    fireEvent.blur(field('Inches'));
    tap('Back');
    expect(onDone).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('are feet sharp once she presses “See my sizes”', () => {
    const { onChange, onDone } = open();
    fill('Feet', '5');
    fill('Pounds', '143');
    expect(saved(onChange)).toEqual({ ...NEW, weightKg: lbToKg(143) });
    tap('See my sizes');
    expect(saved(onChange)).toEqual({ ...NEW, heightCm: feetInchesToCm(5, 0), weightKg: lbToKg(143) });
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('Enter in Feet goes to the blank Inches; there, it says there are none', () => {
    const { onChange, onDone } = open(WITH_SIZE, { adding: true });
    fireEvent.change(field('Feet'), { target: { value: '5' } });
    enter('Feet');
    expect(document.activeElement).toBe(field('Inches'));
    expect(onChange).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    enter('Inches');
    expect(saved(onChange)).toEqual({ ...WITH_SIZE, heightCm: feetInchesToCm(5, 0) });
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('so it does with no sizes to see yet, and leaving then keeps it', () => {
    const { onChange } = open();
    fireEvent.change(field('Feet'), { target: { value: '5' } });
    expect(screen.queryByRole('button', { name: 'See my sizes' })).toBeNull();
    enter('Inches');
    fireEvent.blur(field('Inches'));
    expect(saved(onChange)).toEqual({ ...NEW, heightCm: feetInchesToCm(5, 0) });
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(field('Height, cm').value).toBe('152.4');
  });

  it('a height she gave stays while its inches are blank', () => {
    const { onChange } = open({ ...NEW, heightCm: 170.18 });
    fill('Inches', '');
    tap('Back');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('convert to nothing: the field starts empty, or with the height she gave', () => {
    const { onChange } = open();
    fill('Feet', '5');
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(field('Height, cm').value).toBe('');
    fireEvent.click(screen.getByRole('radio', { name: 'ft, lb' }));
    expect([field('Feet').value, field('Inches').value]).toEqual(['', '']);
    expect(onChange).not.toHaveBeenCalled();
    cleanup();

    const given = open({ ...NEW, heightCm: 170 });
    fill('Inches', '');
    fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
    expect(field('Height, cm').value).toBe('170');
    expect(given.onChange).not.toHaveBeenCalled();
  });
});
