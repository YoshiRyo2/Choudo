// @vitest-environment jsdom
import '../test/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GARMENTS } from '@choudo/core/domain/garments';
import { GarmentCarousel } from './GarmentCarousel';

const garments = GARMENTS.filter((g) => g.category === 'top').slice(0, 4);
const CARD = 200;
const TRACK = 500;

/**
 * Lays the track out: cards CARD wide side by side, the track TRACK wide, offset by its
 * scrollLeft. `scrollIntoView` moves the track only when `moves` says so (the first card can't
 * be centred, so a re-centre on it doesn't move the row).
 */
function layout(track: HTMLElement, moves: () => number | null) {
  track.getBoundingClientRect = () => ({ left: 0, width: TRACK, right: TRACK, top: 0, bottom: 100, height: 100, x: 0, y: 0, toJSON: () => ({}) });
  [...track.children].forEach((child, i) => {
    (child as HTMLElement).getBoundingClientRect = () => {
      const left = i * CARD - track.scrollLeft;
      return { left, width: CARD, right: left + CARD, top: 0, bottom: 100, height: 100, x: left, y: 0, toJSON: () => ({}) };
    };
    (child as HTMLElement).scrollIntoView = () => {
      const to = moves();
      if (to !== null) {
        track.scrollLeft = to;
        fireEvent.scroll(track);
      }
    };
  });
}

describe('GarmentCarousel', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function setup(selectedId: string, moves: () => number | null) {
    const onSelect = vi.fn();
    const view = render(<GarmentCarousel label="Tops" garments={garments} selectedId={selectedId} onSelect={onSelect} />);
    const track = screen.getByRole('list', { name: 'Tops' });
    layout(track, moves);
    // Re-render so the centring effects run against the laid-out track.
    view.rerender(<GarmentCarousel label="Tops" garments={[...garments]} selectedId={selectedId} onSelect={onSelect} />);
    const select = (id: string) => view.rerender(<GarmentCarousel label="Tops" garments={[...garments]} selectedId={id} onSelect={onSelect} />);
    return { onSelect, track, select };
  }

  it('keeps the first card chosen when centring it scrolls the row', () => {
    // Centring the first card can only scroll the row to its start, where the second card is
    // nearest the middle (250): the settle used to pick it instead.
    const { onSelect, track, select } = setup(garments[1]!.id, () => 0);
    track.scrollLeft = 150;
    select(garments[0]!.id);
    act(() => void vi.advanceTimersByTime(500));
    expect(track.scrollLeft).toBe(0);
    expect(onSelect.mock.calls).toEqual([]);
  });

  it('still picks the card a swipe settles on', () => {
    const { onSelect, track } = setup(garments[0]!.id, () => null);
    fireEvent.pointerDown(track);
    track.scrollLeft = 250; // card 2 (400–600) is nearest the middle at 250 + 250 = 500
    fireEvent.scroll(track);
    act(() => void vi.advanceTimersByTime(500));
    expect(onSelect).toHaveBeenLastCalledWith(garments[2]!.id);
  });

  it('counts a scroll that follows a re-centre that didn’t move the row', () => {
    const { onSelect, track } = setup(garments[0]!.id, () => null);
    // The re-centre didn't move anything; a later scroll without a pointer (keyboard focus, say) still picks.
    act(() => void vi.advanceTimersByTime(200));
    track.scrollLeft = 250;
    fireEvent.scroll(track);
    act(() => void vi.advanceTimersByTime(500));
    expect(onSelect).toHaveBeenLastCalledWith(garments[2]!.id);
  });
});
