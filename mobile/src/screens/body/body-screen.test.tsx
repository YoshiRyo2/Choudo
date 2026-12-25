import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { EMPTY_FORM, switchUnits } from '@choudo/core/ui-logic/screens/bodyForm';
import { fieldErrors } from '@choudo/core/ui-logic/screens/bodyFieldErrors';
import { BODY_COPY, GIRTH_NOTE } from '@choudo/core/ui-logic/screens/bodyText';

import { BodyScreen, type BodyScreenProps } from './index';

const MISSING = 'Enter your height and weight to continue.';
const MENS = { heightCm: 175, weightKg: 70, bodyType: 'mens' } as const;

/** First run, as the phone starts it: imperial units (DEFAULT_UNITS). */
async function renderScreen(props: Partial<BodyScreenProps> = {}) {
  const onDone = jest.fn();
  await render(<BodyScreen initial={null} units="imperial" onDone={onDone} {...props} />);
  return { onDone };
}

const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const selected = (label: string) => screen.getByRole('button', { name: label }).props.accessibilityState?.selected;

describe('first run', () => {
  test('the check copy: title, lede and Start checking sizes', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: BODY_COPY.check.title })).toBeTruthy();
    expect(screen.getByText(BODY_COPY.check.lede)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start checking sizes' })).toBeTruthy();
  });

  test('with brand products to show, the feed copy, as on the website', async () => {
    await renderScreen({ hasBrandFeed: true });
    expect(screen.getByRole('header', { name: BODY_COPY.feed.title })).toBeTruthy();
    expect(screen.getByText(BODY_COPY.feed.lede)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show me clothes that fit' })).toBeTruthy();
  });

  test('Women’s clothes and ft, lb are chosen to start with', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Feet')).toBeTruthy();
    expect(screen.getByLabelText('Weight')).toBeTruthy();
    expect(screen.getByText('lb', { includeHiddenElements: true })).toBeTruthy();
    expect(selected('Women’s clothes')).toBe(true);
    expect(selected('ft, lb')).toBe(true);
  });

  test('a decorative hang tag beside the title, hidden from VoiceOver', async () => {
    await renderScreen();
    const tag = screen.getByTestId('first-run-tag', { includeHiddenElements: true });
    expect(tag.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByText('your size')).toBeNull();
    expect(screen.getByText('your size', { includeHiddenElements: true })).toBeTruthy();
  });

  test('bust, waist and hips are there without opening anything; the inseam waits under More measurements', async () => {
    await renderScreen();
    expect(screen.getByRole('header', { name: 'Bust, waist and hips' })).toBeTruthy();
    expect(screen.getByText(GIRTH_NOTE)).toBeTruthy();
    expect(screen.getByLabelText('Full bust')).toBeTruthy();
    expect(screen.getByLabelText('Waist')).toBeTruthy();
    expect(screen.getByLabelText('Hips')).toBeTruthy();
    expect(screen.queryByLabelText('Inseam')).toBeNull();
    expect(screen.queryByLabelText('Bra size')).toBeNull();
    await press('More measurements (inseam, bra size)');
    expect(screen.getByLabelText('Inseam')).toBeTruthy();
    expect(screen.getByLabelText('Bra size')).toBeTruthy();
  });

  test('no mannequin preview, and no fit reference', async () => {
    await renderScreen();
    expect(screen.queryByLabelText(/Mannequin/)).toBeNull();
    expect(screen.queryByText('Your fit reference')).toBeNull();
  });

  test('an empty form: the button says what is missing and saves nothing', async () => {
    const { onDone } = await renderScreen();
    await press('Start checking sizes');
    expect(screen.getByText(MISSING)).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  test('5 ft 7 in and 143 lb go to onDone in imperial', async () => {
    const { onDone } = await renderScreen();
    await type('Feet', '5');
    await type('Inches', '7');
    await type('Weight', '143');
    await press('Start checking sizes');
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ bodyType: 'womens' }), 'imperial');
    expect(screen.queryByText(MISSING)).toBeNull();
  });
});

test("men's clothes: chest, waist and hips; the disclosure is the inseam only, no bra size", async () => {
  await renderScreen();
  await fireEvent.press(screen.getByText('Men’s clothes'));
  expect(screen.getByRole('header', { name: 'Chest, waist and hips' })).toBeTruthy();
  expect(screen.getByLabelText('Chest')).toBeTruthy();
  await press('More measurements (inseam)');
  expect(screen.getByLabelText('Inseam')).toBeTruthy();
  expect(screen.queryByLabelText('Bra size')).toBeNull();
});

test('an empty bust shows est. once height and weight are in; typing hides it', async () => {
  await renderScreen({ units: 'metric' });
  expect(screen.queryByText('est.', { includeHiddenElements: true })).toBeNull();
  await type('Height', '165');
  await type('Weight', '60');
  const bust = screen.getByLabelText('Full bust');
  expect(bust.props.placeholder).toMatch(/^\d+$/);
  expect(bust.props.accessibilityHint).toContain(`Our estimate: ${bust.props.placeholder} cm. Leave blank to use it.`);
  expect(screen.getAllByText('est.', { includeHiddenElements: true })).toHaveLength(3);
  await type('Full bust', '90');
  expect(screen.getAllByText('est.', { includeHiddenElements: true })).toHaveLength(2);
});

test("a height error shows after the field loses focus, and hides once it's fixed", async () => {
  await renderScreen({ units: 'metric' });
  const message = fieldErrors({ ...EMPTY_FORM, heightCm: '300' }).height!;
  await type('Height', '300');
  expect(screen.queryByText(message)).toBeNull();
  await fireEvent(screen.getByLabelText('Height'), 'blur');
  expect(screen.getByText(message)).toBeTruthy();
  await type('Height', '170');
  expect(screen.queryByText(message)).toBeNull();
});

test('text that isn’t a number gets the range line, and the button waits for it', async () => {
  const { onDone } = await renderScreen({ units: 'metric' });
  await type('Height', '170');
  await type('Weight', '65');
  await type('Waist', '71.5.5');
  await press('Start checking sizes');
  expect(screen.getByText('Waist should be 50–180 cm.')).toBeTruthy();
  expect(onDone).not.toHaveBeenCalled();
  await type('Waist', '71.5');
  await press('Start checking sizes');
  expect(onDone).toHaveBeenCalledTimes(1);
});

test('switching to cm, kg converts what was typed', async () => {
  await renderScreen({ units: 'metric' });
  await type('Height', '170');
  await type('Weight', '65');
  await fireEvent.press(screen.getByText('ft, lb'));
  const expected = switchUnits({ ...EMPTY_FORM, heightCm: '170', weight: '65' }, 'imperial');
  expect(screen.getByLabelText('Feet').props.value).toBe(expected.heightFt);
  expect(screen.getByLabelText('Inches').props.value).toBe(expected.heightIn);
  expect(screen.getByLabelText('Weight').props.value).toBe(expected.weight);
});

test('a stored inseam opens More measurements', async () => {
  await renderScreen({ initial: { ...MENS, overrides: { inseamCm: 80 } }, units: 'metric' });
  expect(screen.getByLabelText('Inseam').props.value).toBe('80');
});

test('a valid body shows the estimates under the form', async () => {
  await renderScreen({ units: 'metric' });
  await type('Height', '170');
  await type('Weight', '65');
  expect(screen.getAllByText('estimate').length).toBe(4);
});

describe('editing (the Your size tab)', () => {
  const fitReference = { line: 'No fit reference yet.', isSet: false, onChange: jest.fn(), onRemove: jest.fn() };

  test('Your size, its lede and Save; no hang tag, no Cancel', async () => {
    await renderScreen({ initial: MENS, units: 'metric', fitReference });
    expect(screen.getByRole('header', { name: 'Your size' })).toBeTruthy();
    expect(screen.getByText(BODY_COPY.editing.lede)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
    expect(screen.queryByTestId('first-run-tag', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(screen.getByRole('header', { name: 'Your fit reference' })).toBeTruthy();
  });

  test('Save saves and announces Saved', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => {});
    const { onDone } = await renderScreen({ initial: MENS, units: 'metric', fitReference });
    await type('Height', '180');
    await press('Save');
    expect(onDone).toHaveBeenCalledWith(expect.objectContaining({ heightCm: 180 }), 'metric');
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Saved', { queue: true });
    announce.mockRestore();
  });

  test('saved: the Saved line shows until the next change', async () => {
    await renderScreen({ initial: MENS, units: 'metric', fitReference, saved: true });
    // Shown, not a live region: the announcement on Save already says it once.
    expect(screen.getByText('Saved').props.accessibilityLiveRegion).toBeUndefined();
    await type('Height', '181');
    expect(screen.queryByText('Saved')).toBeNull();
  });
});

test('no Test mode switch without testMode', async () => {
  await renderScreen();
  expect(screen.queryByRole('switch')).toBeNull();
});

test('the Test mode switch, in development, reports changes', async () => {
  const onChange = jest.fn();
  await renderScreen({ testMode: { on: false, onChange } });
  await fireEvent(screen.getByRole('switch'), 'valueChange', true);
  expect(onChange).toHaveBeenCalledWith(true);
});

test('taps reach buttons while the keyboard is up', async () => {
  await renderScreen();
  expect(screen.getByTestId('body-scroll').props.keyboardShouldPersistTaps).toBe('handled');
});

describe('type (typography: ≤ 600 weight, ≥ 12 pt)', () => {
  const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text, { includeHiddenElements: true }).props.style);

  test('the hang tag: semibold, nothing under 12 pt', async () => {
    await renderScreen();
    for (const text of ['?', 'your size']) {
      expect(styleOf(text).fontFamily).toMatch(/600SemiBold$/);
      expect(styleOf(text).fontSize).toBeGreaterThanOrEqual(12);
    }
  });

  test('field legends, the fit reference title and the estimates are semibold, not bold', async () => {
    await renderScreen({ initial: MENS, units: 'metric', fitReference: { line: 'x', isSet: false, onChange: jest.fn(), onRemove: jest.fn() } });
    expect(styleOf('Height').fontFamily).toBe('HankenGrotesk_600SemiBold');
    expect(styleOf('Your fit reference').fontFamily).toBe('HankenGrotesk_600SemiBold');
    expect(StyleSheet.flatten(screen.getAllByText(/^\d+ cm$/)[0]!.props.style).fontFamily).toBe('HankenGrotesk_600SemiBold');
  });
});
