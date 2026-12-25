// @vitest-environment jsdom
import '../test/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { openingTab, TabBar, type Tab } from './TabBar';

function bar(current: Tab) {
  const onChange = vi.fn();
  render(<TabBar current={current} onChange={onChange} />);
  return { onChange };
}
const current = () => screen.queryAllByRole('button', { current: 'page' }).map((b) => b.textContent);

it('has four items, and the Fitting room isn’t one', () => {
  bar('discover');
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['For you', 'Check a link', 'Saved', 'Your size']);
});

it('marks only the tab you’re on', () => {
  bar('discover');
  expect(current()).toEqual(['For you']);
});

it('marks none in the Fitting room', () => {
  bar('fitting');
  expect(current()).toEqual([]);
});

it('Your size is a tab like the others', () => {
  const { onChange } = bar('size');
  expect(current()).toEqual(['Your size']);
  fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
  expect(onChange).toHaveBeenCalledWith('size');
});

it('a tab goes to its section', () => {
  const { onChange } = bar('check');
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(onChange).toHaveBeenCalledWith('closet');
});

it('opens on Your size until there are both sizes and brand products', () => {
  const open = (hasSizes: boolean, hasBrandFeed: boolean) => openingTab({ hasSizes, hasBrandFeed });
  expect([open(false, false), open(false, true), open(true, false), open(true, true)]).toEqual(['size', 'size', 'size', 'discover']);
});
