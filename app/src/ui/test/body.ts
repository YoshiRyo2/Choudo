import { fireEvent, screen } from '@testing-library/react';

/** Fill in Your size in cm and kg (a first visit starts in ft and lb). Doesn't submit. */
export function enterBody(heightCm: number, weightKg: number): void {
  fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Height' }), { target: { value: String(heightCm) } });
  fireEvent.change(screen.getByRole('textbox', { name: 'Weight' }), { target: { value: String(weightKg) } });
}
