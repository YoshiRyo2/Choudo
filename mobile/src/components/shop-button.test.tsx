import { fireEvent, render, screen } from '@testing-library/react-native';
import { outboundUrl } from '@choudo/core/domain/links';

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

test('opens the product’s page in the in-app browser', async () => {
  await render(<ShopButton product={product} size="S" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Shop the S at Edikted' }));
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(outboundUrl(product));
});
