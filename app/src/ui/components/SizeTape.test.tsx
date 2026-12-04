// @vitest-environment jsdom
import '../test/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SizeTape } from './SizeTape';

const marks = [
  { label: 'bust', at: 2.5 / 6 },
  { label: 'hips', at: 1 },
];

it('a button per size, the picked one pressed, and a line where each measurement falls', () => {
  const onSelect = vi.fn();
  render(<SizeTape brand="Edikted" sizes={['XS', 'S', 'M', 'L', 'XL', 'XXL']} selected="M" marks={marks} onSelect={onSelect} />);
  const tape = within(screen.getByRole('group', { name: 'Where your bust and hips fall on Edikted’s sizes' }));
  expect(tape.getAllByRole('button').map((b) => b.textContent)).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL']);
  expect(tape.getByRole('button', { pressed: true }).textContent).toBe('M');
  expect([...document.querySelectorAll<HTMLElement>('.size-tape__mark')].map((m) => m.style.left)).toEqual(['41.67%', '100%']);
  fireEvent.click(tape.getByRole('button', { name: 'L' }));
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('L');
});

it('labels close together stack; ones apart share a row', () => {
  const at = (...places: number[]) => places.map((place, i) => ({ label: ['bust', 'waist', 'hips'][i]!, at: place }));
  const rows = () => [...document.querySelectorAll<HTMLElement>('.size-tape__label')].map((l) => l.style.gridRow);
  const { unmount } = render(<SizeTape brand="Edikted" sizes={['S', 'M']} selected="M" marks={at(0.5, 0.5, 0.9)} onSelect={() => {}} />);
  expect(rows()).toEqual(['1', '2', '1']);
  unmount();
  render(<SizeTape brand="Edikted" sizes={['S', 'M']} selected="M" marks={at(0.5, 0.5, 0.5)} onSelect={() => {}} />);
  expect(rows()).toEqual(['1', '2', '3']);
});
