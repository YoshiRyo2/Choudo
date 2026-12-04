// @vitest-environment jsdom
import '../test/dom';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { track } from '../analytics';
import { useCloset } from './useCloset';

vi.mock('../analytics', () => ({ track: vi.fn() }));

it('toggle saves, then takes it back; only the save is counted', () => {
  localStorage.clear();
  const { result } = renderHook(useCloset);
  act(() => result.current.toggle('edikted:1', 'M'));
  expect(result.current.liked).toEqual(['edikted:1']);
  expect(result.current.swipes[0]).toMatchObject({ sizeShown: 'M' });
  act(() => result.current.toggle('edikted:1', 'M'));
  expect(result.current.liked).toEqual([]);
  expect(vi.mocked(track).mock.calls).toEqual([['garment-saved']]);
});
