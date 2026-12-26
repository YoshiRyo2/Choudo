import Storage from 'expo-sqlite/kv-store';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { BodyRecord } from '@choudo/core/domain/sizes';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import CheckRoute from '@/app/(tabs)/check';
import RootLayout from '@/app/_layout';
import ItemRoute from '@/app/item/[id]';
import { forgetThisLaunch } from '@/hooks/use-persistent-state';

/** Screens that draw, and ask, with only a size she wears stored: no height, no weight. */
const NAMED: BodyRecord = { bodyType: 'womens', worn: [{ shop: 'edikted', kind: 'top', size: 'M', fit: 'right' }] };
const Home = () => null;

async function open(initialUrl: string) {
  Storage.setItemSync(STORAGE_KEYS.body, JSON.stringify(NAMED));
  await renderRouter({ _layout: RootLayout, index: Home, check: CheckRoute, 'item/[id]': ItemRoute }, { initialUrl });
}
beforeEach(() => {
  Storage.clearSync();
  forgetThisLaunch();
});

test('Check: a link is answered from her size, and what it needs is asked for and kept with it', async () => {
  await open('/check');
  await fireEvent.changeText(screen.getByLabelText('Product link'), 'https://edikted.com/products/old-lace-dress');
  await fireEvent.press(screen.getByRole('button', { name: 'Check size' }));
  expect(screen.getByRole('header', { name: 'What size bottoms do you wear at Edikted?' })).toBeTruthy();
  await act(() => fireEvent.press(screen.getByRole('button', { name: 'L' })));
  expect(screen.getByText(/confidence|Rough guess/)).toBeTruthy();
  expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.body)!)).toEqual({
    ...NAMED,
    worn: [...NAMED.worn!, { shop: 'edikted', kind: 'bottoms', size: 'L', fit: 'right' }],
  });
});

test('an item page stays, and asks', async () => {
  await open('/item/gildan-5000');
  expect(screen).toHavePathname('/item/gildan-5000');
  expect(screen.getByRole('header', { name: 'How tall are you?' })).toBeTruthy();
});

test('it leaves only for a piece that’s gone', async () => {
  await open('/item/nothing%3A1');
  expect(screen).toHavePathname('/');
});
