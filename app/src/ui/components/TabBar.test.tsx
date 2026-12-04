// @vitest-environment jsdom
import '../test/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { openingTab, TabBar, type Tab } from './TabBar';

function bar(current: Tab) {
  const onChange = vi.fn();
  const onYourSize = vi.fn();
  render(<TabBar current={current} onChange={onChange} onYourSize={onYourSize} />);
  return { onChange, onYourSize };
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

it('Your size opens the body screen: it isn’t a tab', () => {
  const { onChange, onYourSize } = bar('check');
  fireEvent.click(screen.getByRole('button', { name: 'Your size' }));
  expect(onYourSize).toHaveBeenCalledOnce();
  expect(onChange).not.toHaveBeenCalled();
});

it('a tab goes to its section', () => {
  const { onChange } = bar('check');
  fireEvent.click(screen.getByRole('button', { name: 'Saved' }));
  expect(onChange).toHaveBeenCalledWith('closet');
});

it('opens on For you only when there are brand products', () => {
  expect([openingTab(true), openingTab(false)]).toEqual(['discover', 'check']);
});
