import { fireEvent, screen } from '@testing-library/react';

/** From the first look: her height and weight in cm and kg (a first visit starts in ft and lb), then on to her sizes. */
export function enterBody(heightCm: number, weightKg: number): void {
  const type = (name: string, value: number) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value: String(value) } });
  fireEvent.click(screen.getByRole('button', { name: 'Use height and weight' }));
  fireEvent.click(screen.getByRole('radio', { name: 'cm, kg' }));
  type('Height, cm', heightCm);
  type('Weight, kg', weightKg);
  fireEvent.click(screen.getByRole('button', { name: 'See my sizes' }));
}
