// @vitest-environment jsdom
import '../test/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FieldError, NumberInput, type NumberInputProps } from './NumberInput';

const NOTE = 'Our estimate: 88 cm. Leave blank to use it.';

function open(props: Partial<NumberInputProps>) {
  render(
    <>
      <NumberInput id="bust" label="Full bust" unit="cm" value="" placeholder="88" estimateNote={NOTE} onChange={() => {}} {...props} />
      <FieldError id="bust-error" message={props.invalid ? 'Too big.' : undefined} />
    </>,
  );
}
const described = (description: string) => screen.queryByRole('textbox', { name: 'Full bust', description });

describe('an estimate in the box', () => {
  it('says it’s an estimate while the box is blank', () => {
    open({});
    expect(screen.getByText('est.')).toBeTruthy();
    expect(described(NOTE)).not.toBeNull();
  });

  it('says nothing once there’s a value', () => {
    open({ value: '90' });
    expect(screen.queryByText('est.')).toBeNull();
    expect(described('')).not.toBeNull();
  });

  it('says nothing without an estimate to show', () => {
    open({ placeholder: '' });
    expect(screen.queryByText('est.')).toBeNull();
    expect(described('')).not.toBeNull();
  });

  it('keeps the error in the description', () => {
    open({ invalid: true, errorId: 'bust-error' });
    expect(described(`Too big. ${NOTE}`)).not.toBeNull();
  });
});
