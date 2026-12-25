// @vitest-environment jsdom
import '../test/dom';
import { useState } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceKind } from '@choudo/core/domain/links';
import { missingNeed, shopBody, type BodyRecord, type Need, type WornSize } from '@choudo/core/domain/sizes';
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
  const view = render(
    <AskMissing kind={kind} need={need} from="edikted" record={record} units={units} onChange={onChange}>
      <p>The answer</p>
    </AskMissing>,
  );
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
  it('by touch, a pause ending under her finger waits until the tap is over', () => {
    const { onChange } = show();
    type('Waist, in', '28');
    fireEvent.pointerDown(document.body);
    wait(5000);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.pointerUp(document.body);
    fireEvent.mouseDown(document.body);
    fireEvent.mouseUp(document.body);
    wait(0);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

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
    rerender(
      <AskMissing kind="dress" need="waist-or-hips" from="edikted" record={saved} units="metric" onChange={onChange}>
        <p>The answer</p>
      </AskMissing>,
    );
    type('Hips, cm', '');
    wait(2000);
    expect(onChange).toHaveBeenCalledTimes(1);
    fireEvent.blur(field('Hips, cm'));
    expect(onChange.mock.calls[1]).toEqual([BUST_ONLY]);
  });

  it('a number typed just before the screen closes counts, once', () => {
    const { onChange, unmount } = show(BUST_ONLY, { units: 'metric' });
    type('Hips, cm', '101');
    unmount();
    wait(2000);
    expect(onChange.mock.calls).toEqual([[{ bodyType: 'womens', overrides: { chestCm: 88, hipsCm: 101 } }]]);
  });

  it.each(['', '3', '38..'])('the screen closes on “%s”: nothing is saved', (text) => {
    const { onChange, unmount } = show();
    type('Hips, in', '38');
    wait(700);
    expect(onChange).toHaveBeenCalledTimes(1);
    type('Hips, in', text);
    unmount();
    wait(2000);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

/** As a screen uses it: what she answers is kept, and the answer stands in its place once nothing is missing. */
describe('with an answer to show', () => {
  let saved: BodyRecord;
  /** Not a dress, or a dress after all. */
  const otherKind = () => fireEvent.click(screen.getByRole('button', { name: 'Not a dress?' }));
  function Screen({ first, kind: firstKind }: { first: BodyRecord; kind: PieceKind }) {
    const [record, setRecord] = useState(first);
    const [kind, setKind] = useState(firstKind);
    saved = record;
    return (
      <>
        <input aria-label="Product link" />
        <button type="button" onClick={() => setKind(kind === 'top' ? 'dress' : 'top')}>
          Not a dress?
        </button>
        <AskMissing kind={kind} need={missingNeed(kind, shopBody(record))} from="edikted" record={record} units="imperial" onChange={setRecord}>
          <p data-answer tabIndex={-1}>
            The answer
          </p>
        </AskMissing>
        <a href="#shop">Open at Edikted</a>
      </>
    );
  }
  const open = (first: BodyRecord = HER, kind: PieceKind = 'dress') => render(<Screen first={first} kind={kind} />);
  const question = () => screen.queryByRole('group');
  const answer = () => screen.queryByText('The answer');
  const hips = () => saved.overrides?.hipsCm;
  const size = (name: string) => screen.getByRole('button', { name });
  const settle = () => wait(0);

  function typeIn(name: string, value: string) {
    act(() => field(name).focus());
    type(name, value);
  }
  /** A tap in the order a browser sends it, `during` it still down. */
  function press(el: HTMLElement, during: () => void = () => {}) {
    fireEvent.mouseDown(el);
    act(() => el.focus());
    during();
    fireEvent.mouseUp(el);
    fireEvent.click(el, { detail: 1 });
    settle();
  }

  it('shows the answer alone when nothing is missing', () => {
    open({ ...HER, overrides: { hipsCm: 96 } });
    expect(question()).toBeNull();
    expect(answer()).toBeTruthy();
  });

  it('a pause mid-number: the answer comes under the field, which keeps its text and focus, and follows what she types next', () => {
    open();
    typeIn('Hips, in', '38');
    expect(answer()).toBeNull();
    wait(900);
    expect(answer()).toBeTruthy();
    const input = field('Hips, in');
    expect([input.value, document.activeElement]).toEqual(['38', input]);
    type('Hips, in', '38.8');
    wait(900);
    expect(field('Hips, in')).toBe(input);
    expect(hips()).toBeCloseTo(98.552);
  });

  it('waist, then Tab, then hips: both count, and the question goes once she leaves it', () => {
    open();
    typeIn('Waist, in', '28');
    act(() => field('Hips, in').focus());
    settle();
    expect(answer()).toBeTruthy();
    typeIn('Hips, in', '38.5');
    act(() => screen.getByRole('link').focus());
    settle();
    expect(saved.overrides).toMatchObject({ waistCm: expect.closeTo(71.12), hipsCm: expect.closeTo(97.79) });
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('link'));
  });

  it('a size pressed right after typing counts, and nothing moves under the press', () => {
    open();
    typeIn('Hips, in', '36');
    const large = size('L');
    press(large, () => {
      wait(2000);
      expect(size('L')).toBe(large);
      expect(answer()).toBeNull();
    });
    expect(saved.worn).toEqual([ED_TOP, { shop: 'edikted', kind: 'bottoms', size: 'L', fit: 'right' }]);
    expect(hips()).toBeCloseTo(91.44);
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(answer());
  });

  it('leaving for the link field: the number counts, the question goes, and focus stays where she put it', () => {
    open();
    typeIn('Hips, in', '38');
    press(field('Product link'), () => expect(answer()).toBeNull());
    expect(hips()).toBeCloseTo(96.52);
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(field('Product link'));
  });

  it('a wrong number she leaves for something: no message moves it until the press is over', () => {
    open();
    typeIn('Hips, in', '380');
    press(screen.getByRole('link'), () => expect(screen.queryByText(/^Hips should be/)).toBeNull());
    expect(screen.getByText(/^Hips should be/)).toBeTruthy();
    expect(question()).toBeTruthy();
  });

  it('only the start of a number was saved, and what she left is wrong: the start goes too', () => {
    open();
    typeIn('Hips, in', '38');
    wait(900);
    type('Hips, in', '388');
    act(() => field('Product link').focus());
    settle();
    expect(saved).toEqual(HER);
    expect(answer()).toBeNull();
    expect(field('Hips, in').value).toBe('388');
    expect(field('Hips, in').getAttribute('aria-invalid')).toBe('true');
  });

  it.each(['38..', '38.8.8'])('a pause saved 38, and she left “%s”: 38 isn’t her answer, and the question stays with what’s wrong', (text) => {
    open();
    typeIn('Hips, in', '38');
    wait(900);
    type('Hips, in', text);
    act(() => field('Product link').focus());
    settle();
    expect(saved).toEqual(HER);
    expect(answer()).toBeNull();
    expect(question()).toBeTruthy();
    expect(field('Hips, in').value).toBe(text);
    expect(screen.getByText(/^Hips should be/)).toBeTruthy();
  });

  it('a pause that waited for a press saves the number on show', () => {
    open();
    typeIn('Waist, in', '28');
    fireEvent.mouseDown(field('Waist, in'));
    wait(900);
    type('Waist, in', '28.5');
    fireEvent.mouseUp(field('Waist, in'));
    fireEvent.keyDown(field('Waist, in'), { key: 'Enter' });
    expect(saved.overrides?.waistCm).toBeCloseTo(28.5 * 2.54);
    expect(question()).toBeNull();
  });

  it('the next field typed in before the press is over: both count', () => {
    open();
    typeIn('Waist, in', '28');
    press(field('Hips, in'), () => type('Hips, in', '38.5'));
    wait(700);
    expect(saved.overrides).toMatchObject({ waistCm: expect.closeTo(71.12), hipsCm: expect.closeTo(97.79) });
  });

  it('the same with a wrong number first: it’s said, and the good one counts', () => {
    open();
    typeIn('Waist, in', '280');
    press(field('Hips, in'), () => type('Hips, in', '38.5'));
    wait(700);
    expect(screen.getByText(/^Waist should be/)).toBeTruthy();
    expect(saved.overrides).toEqual({ inseamCm: 80.3, hipsCm: expect.closeTo(97.79) });
  });

  it('Enter goes to the answer; on a wrong number or none it stays put', () => {
    open();
    for (const wrong of ['', '380']) {
      typeIn('Hips, in', wrong);
      fireEvent.keyDown(field('Hips, in'), { key: 'Enter' });
      expect(document.activeElement).toBe(field('Hips, in'));
    }
    type('Hips, in', '38');
    fireEvent.keyDown(field('Hips, in'), { key: 'Enter' });
    expect(question()).toBeNull();
    expect(document.activeElement).toBe(answer());
  });

  describe('one good number and one wrong one', () => {
    function leaveWrong() {
      open();
      typeIn('Waist, in', '28');
      typeIn('Hips, in', '380');
      press(field('Product link'));
    }
    const message = () => screen.queryByText(/^Hips should be/);

    it('she leaves: the question and what’s wrong stay, with the answer from the good one under them', () => {
      leaveWrong();
      expect(question()).toBeTruthy();
      expect(message()).toBeTruthy();
      expect([field('Waist, in').value, field('Hips, in').value]).toEqual(['28', '380']);
      expect(answer()).toBeTruthy();
      expect(saved.overrides).toEqual({ inseamCm: 80.3, waistCm: expect.closeTo(71.12) });
      expect(document.activeElement).toBe(field('Product link'));
    });

    it.each([
      ['corrected', '38', 96.52],
      ['emptied', '', undefined],
    ])('it closes once the wrong one is %s and she leaves', (_, text, cm) => {
      leaveWrong();
      typeIn('Hips, in', text);
      expect(question()).toBeTruthy();
      press(field('Product link'));
      expect(question()).toBeNull();
      expect(answer()).toBeTruthy();
      expect(hips()).toEqual(cm && expect.closeTo(cm));
    });

    it('or once she taps a size', () => {
      leaveWrong();
      press(size('L'));
      expect(question()).toBeNull();
      expect(document.activeElement).toBe(answer());
      expect(hips()).toBeUndefined();
    });

    it('Enter goes to the wrong field, from either one', () => {
      open();
      typeIn('Waist, in', '280');
      typeIn('Hips, in', '38');
      fireEvent.keyDown(field('Hips, in'), { key: 'Enter' });
      expect(hips()).toBeCloseTo(96.52);
      expect(document.activeElement).toBe(field('Waist, in'));
      fireEvent.keyDown(field('Waist, in'), { key: 'Enter' });
      expect(document.activeElement).toBe(field('Waist, in'));
      expect(screen.getByText(/^Waist should be/)).toBeTruthy();
      type('Waist, in', '28');
      fireEvent.keyDown(field('Waist, in'), { key: 'Enter' });
      expect(question()).toBeNull();
      expect(document.activeElement).toBe(answer());
    });
  });

  it('a second thing missing: it asks for that only once she’s done with the first', () => {
    open({ bodyType: 'womens' });
    typeIn('Bust, in', '34');
    wait(900);
    expect(field('Bust, in').value).toBe('34');
    expect(question()!.textContent).toContain('Dresses need your bust.');
    fireEvent.keyDown(field('Bust, in'), { key: 'Enter' });
    expect(question()!.textContent).toContain('Dresses need your waist or hips too.');
    expect(document.activeElement).toBe(question());
    expect(answer()).toBeNull();
  });

  it('somewhere that can’t be focused, or another window, leaves the question up', () => {
    open();
    typeIn('Hips, in', '38');
    act(() => field('Hips, in').blur());
    wait(2000);
    expect(field('Hips, in').value).toBe('38');
    expect(answer()).toBeTruthy();
  });

  it('another kind of piece: its own question or answer at once', () => {
    open();
    typeIn('Hips, in', '38');
    wait(900);
    fireEvent.click(screen.getByRole('button', { name: 'Not a dress?' }));
    expect(question()).toBeNull();
    expect(answer()).toBeTruthy();
  });

  it('and back again: the question she had answered doesn’t return', () => {
    open();
    typeIn('Hips, in', '38');
    wait(900);
    expect(question()).toBeTruthy();
    otherKind();
    otherKind();
    expect(question()).toBeNull();
    expect(answer()).toBeTruthy();
  });

  it('a press that takes the whole screen away still keeps the number', () => {
    const { unmount } = open();
    typeIn('Hips, in', '38');
    fireEvent.mouseDown(document.body);
    act(() => field('Hips, in').blur());
    fireEvent.mouseUp(document.body);
    expect(hips()).toBeCloseTo(96.52);
    unmount();
  });
});
