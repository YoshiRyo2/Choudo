import { AccessibilityInfo, Keyboard } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { estimateBody } from '@choudo/core/domain/body';
import { shopBody } from '@choudo/core/domain/sizes';
import { preferenceSpec } from '@choudo/core/domain/fit';
import { parseProductLink, readyFetchedGarment, uniqloToSeedGarment, type UniqloLink } from '@choudo/core/domain/links';
import sizeChart from '@choudo/core/domain/links/__fixtures__/uniqlo-size-charts-E424873-000.json';
import product from '@choudo/core/domain/links/__fixtures__/uniqlo-details-E424873-000.json';
import type { ReadyFetched } from '@choudo/core/ui-logic/state/fetched';

import type { CheckState } from '@/links/use-link-check';

import { CheckScreen, type CheckScreenProps } from './index';

jest.mock('expo-web-browser', () => ({ __esModule: true, openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })) }));

const TEE_URL = 'https://www.uniqlo.com/us/en/products/E424873-000/00';
const converted = uniqloToSeedGarment(sizeChart, product, parseProductLink(TEE_URL) as UniqloLink, '2026-11-26');
if (!converted.ok) throw new Error(converted.reason);
const tee: ReadyFetched = { garment: readyFetchedGarment(converted.garment)!, product: converted.product, fetchedAt: '2026-11-26T00:00:00.000Z' };

async function show(state: CheckState = { kind: 'idle' }, more: Partial<CheckScreenProps> = {}) {
  const props: CheckScreenProps = {
    model: estimateBody({ heightCm: 163, weightKg: 56, bodyType: 'womens' }),
    shop: shopBody({ heightCm: 163, weightKg: 56, bodyType: 'womens' }),
    record: { heightCm: 163, weightKg: 56, bodyType: 'womens' },
    onRecordChange: jest.fn(),
    preference: preferenceSpec(null, null),
    units: 'metric',
    hasFitReference: false,
    state,
    recent: [],
    candidates: [],
    testing: false,
    onCheck: jest.fn(),
    onRetry: jest.fn(),
    onOpenRecent: jest.fn(),
    onOpenItem: jest.fn(),
    onTryOn: jest.fn(),
    onOpenProduct: jest.fn(),
    onEditBody: jest.fn(),
    onColor: jest.fn(),
    ...more,
  };
  await render(<CheckScreen {...props} />);
  return props;
}

const field = () => screen.getByLabelText('Product link');

afterEach(() => jest.restoreAllMocks());

test('a visible Product link label over the field, which shows what to paste', async () => {
  await show();
  // The heading is for VoiceOver only: the field comes first.
  expect(screen.getByRole('header', { name: 'Check a link' })).toBeTruthy();
  expect(screen.queryByText('Check a link')).toBeNull();
  expect(screen.queryByText(/What size should I buy/)).toBeNull();
  expect(screen.getByText('Product link')).toBeTruthy();
  expect(field().props.placeholder).toBe('Paste a product link');
  expect(field().props.returnKeyType).toBe('go');
});

test('Check size checks the pasted link and puts the keyboard away', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  const props = await show();
  await fireEvent.changeText(field(), TEE_URL);
  await fireEvent.press(screen.getByRole('button', { name: 'Check size' }));
  expect(props.onCheck).toHaveBeenCalledWith(TEE_URL);
  expect(dismiss).toHaveBeenCalled();
});

test('the keyboard’s Go key checks the link too, and puts the keyboard away', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  const props = await show();
  await fireEvent.changeText(field(), TEE_URL);
  await fireEvent(field(), 'submitEditing');
  expect(props.onCheck).toHaveBeenCalledWith(TEE_URL);
  expect(dismiss).toHaveBeenCalled();
});

test('while a link is being read, Check size does nothing more', async () => {
  const props = await show({ kind: 'loading', brand: 'uniqlo' });
  expect(screen.getByTestId('check-loading')).toHaveTextContent('Reading Uniqlo’s size chart…');
  await fireEvent.press(screen.getByRole('button', { name: 'Check size' }));
  expect(props.onCheck).not.toHaveBeenCalled();
});

test('an error shows its text, is announced, and Retry tries again', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const props = await show({ kind: 'error', error: 'network', brand: 'uniqlo' });
  const error = within(screen.getByTestId('check-error'));
  const message = 'Couldn’t reach Uniqlo. Check your connection and try again.';
  expect(error.getByText(message)).toBeTruthy();
  expect(screen.getByTestId('check-error').props.accessibilityLiveRegion).toBe('polite');
  expect(announce).toHaveBeenCalledWith(message);
  await fireEvent.press(error.getByRole('button', { name: 'Retry' }));
  expect(props.onRetry).toHaveBeenCalled();
});

test('a recent check opens that result', async () => {
  const props = await show({ kind: 'idle' }, { recent: [tee] });
  const recent = within(screen.getByTestId('check-recent'));
  expect(recent.getByRole('header', { name: 'Recent checks' })).toBeTruthy();
  expect(recent.getByText('Uniqlo · $14.90')).toBeTruthy();
  await fireEvent.press(recent.getByRole('button', { name: 'Uniqlo Crew Neck T-Shirt' }));
  expect(props.onOpenRecent).toHaveBeenCalledWith('uniqlo-E424873-000');
});
