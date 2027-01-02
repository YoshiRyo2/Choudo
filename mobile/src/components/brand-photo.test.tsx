import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { fakeProduct } from '@/tests/fixtures/brand-products';

import { BrandPhoto } from './brand-photo';

const product = fakeProduct(1, { photos: ['https://cdn.shopify.com/a.jpg', 'https://cdn.shopify.com/b.jpg?v=2'] });
const uri = () => (screen.getByLabelText('Edikted Lace Top 1').props.source as { uri: string }[])[0]!.uri;

test('the brand’s photo, cropped to fill (never warped), named for VoiceOver', async () => {
  await render(<BrandPhoto product={product} style={{ height: 200 }} />);
  const photo = screen.getByLabelText('Edikted Lace Top 1');
  expect(photo.props.contentFit).toBe('cover');
  expect(uri()).toBe('https://cdn.shopify.com/a.jpg?width=800');
});

test('cropped at its middle unless told where', async () => {
  await render(<BrandPhoto product={product} />);
  const middle = screen.getByLabelText('Edikted Lace Top 1').props.contentPosition;
  await render(<BrandPhoto product={product} contentPosition="center" />);
  expect(screen.getByLabelText('Edikted Lace Top 1').props.contentPosition).toEqual(middle);
  await render(<BrandPhoto product={product} contentPosition={{ top: '12%', left: '50%' }} />);
  expect(screen.getByLabelText('Edikted Lace Top 1').props.contentPosition).toEqual({ top: '12%', left: '50%' });
});

test('index picks another photo; a photo that fails gives way to the next', async () => {
  await render(<BrandPhoto product={product} index={1} style={{ height: 200 }} />);
  expect(uri()).toBe('https://cdn.shopify.com/b.jpg?v=2&width=800');
  await render(<BrandPhoto product={product} style={{ height: 200 }} />);
  await act(() => fireEvent(screen.getByLabelText('Edikted Lace Top 1'), 'error', { nativeEvent: { error: 'nope' } }));
  expect(uri()).toBe('https://cdn.shopify.com/b.jpg?v=2&width=800');
});

test('kept on disk only, unless told otherwise', async () => {
  const policy = () => screen.getByLabelText('Edikted Lace Top 1').props.cachePolicy;
  await render(<BrandPhoto product={product} />);
  expect(policy()).toBeUndefined();
  await render(<BrandPhoto product={product} cachePolicy="memory-disk" />);
  expect(policy()).toBe('memory-disk');
});

test('no photo left: nothing but the placeholder fill', async () => {
  await render(<BrandPhoto product={fakeProduct(2, { photos: [] })} style={{ height: 200 }} />);
  expect(screen.queryByLabelText('Edikted Lace Top 2')).toBeNull();
});
