import { fireEvent, screen } from '@testing-library/react';

/**
 * Open the Fitting room as people do: For you, a catalogue garment's Fit details, "Try … in the fitting room".
 * It tries on a bottom, so a stored top stays on.
 */
export function goToFittingRoom(): void {
  fireEvent.click(screen.getByRole('button', { name: 'For you' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Bottoms' }));
  // Brand products have photos; catalogue garments are drawn.
  const card = [...document.querySelectorAll('.feed-card__open')].find((b) => b.querySelector('.garment-icon'));
  fireEvent.click(card!);
  fireEvent.click(screen.getByRole('button', { name: /^Try .* in the fitting room$/ }));
}
