import { fireEvent, render, screen } from '@testing-library/react-native';
import { outboundUrl } from '@choudo/core/domain/links';

import Storage from 'expo-sqlite/kv-store';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';

import { forgetThisLaunch } from '@/hooks/use-persistent-state';
import { fakeProduct } from '@/tests/fixtures/brand-products';

import { ShopButton } from './shop-button';

jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));
const WebBrowser = jest.requireMock('expo-web-browser') as { openBrowserAsync: jest.Mock };

const product = fakeProduct(1);

test('with a size you can buy: "Shop the S at Edikted"', async () => {
  await render(<ShopButton product={product} size="S" />);
  expect(screen.getByRole('button', { name: 'Shop the S at Edikted' })).toBeTruthy();
});

test('without one: "Shop at Edikted"', async () => {
  await render(<ShopButton product={product} />);
  expect(screen.getByRole('button', { name: 'Shop at Edikted' })).toBeTruthy();
});

test('keeps the tap on the phone, with the size it named, for "How did it fit?"', async () => {
  Storage.clearSync();
  forgetThisLaunch();
  await render(<ShopButton product={product} size="S" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Shop the S at Edikted' }));
  expect(JSON.parse(Storage.getItemSync(STORAGE_KEYS.fitFeedback)!)).toEqual([expect.objectContaining({ productId: product.id, size: 'S' })]);
});

test('opens the product’s page in the in-app browser', async () => {
  await render(<ShopButton product={product} size="S" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Shop the S at Edikted' }));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(outboundUrl(product));
});
