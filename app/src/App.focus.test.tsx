// @vitest-environment jsdom
// A page that takes the place of the button she used starts from its title, or a screen reader says nothing of it.
import './ui/test/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { App } from './App';
import { arriveAtApp } from './ui/test/browserHistory';
import { enterBody } from './ui/test/body';

const tap = (name: string) => {
  const button = screen.getByRole('button', { name });
  button.focus();
  fireEvent.click(button);
};
const title = () => screen.getByRole('heading', { level: 1 });

beforeEach(async () => {
  await arriveAtApp();
  localStorage.clear();
  sessionStorage.clear();
});

it('the height page and the men’s form start from their title', () => {
  render(<App />);
  expect(document.activeElement).toBe(document.body);
  tap('Use height and weight');
  expect(title().textContent).toBe('Use your height and weight.');
  expect(document.activeElement).toBe(title());
  tap('Shop men’s clothes');
  expect(title().textContent).toBe('Your height, weight and measurements.');
  expect(document.activeElement).toBe(title());
});

it('Your size starts from its title when the height page closes', () => {
  render(<App />);
  enterBody(165, 60);
  expect(title().textContent).toMatch(/shop by shop/);
  expect(document.activeElement).toBe(title());
});

it('a tab keeps the focus on its button', () => {
  render(<App />);
  enterBody(165, 60);
  tap('Check a link');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Check a link' }));
});
