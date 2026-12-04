// @vitest-environment jsdom
import '../test/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SizeTabs } from './SizeTabs';

it('the sizes in order, the chosen one pressed, sold-out ones named as such', () => {
  const onSelect = vi.fn();
  render(<SizeTabs sizes={['S', 'M', 'L']} selected="M" soldOut={['L']} onSelect={onSelect} />);
  const tabs = within(screen.getByRole('group', { name: 'Sizes' })).getAllByRole('button');
  expect(tabs.map((t) => t.textContent)).toEqual(['S', 'M', 'L, sold out']);
  expect(tabs.map((t) => t.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
  fireEvent.click(screen.getByRole('button', { name: /^L.*sold out$/ }));
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('L');
});
