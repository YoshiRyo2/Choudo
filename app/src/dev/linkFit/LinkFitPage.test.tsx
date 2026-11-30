// @vitest-environment jsdom
import '../../ui/test/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReadReply } from './replies';
import { garmentSeed } from './toGarment';
import { bodyRead, garmentRead } from './testReads';

const api = vi.hoisted(() => ({
  readLink: vi.fn(),
  cutOut: vi.fn(),
  logRun: vi.fn(),
  answerKey: vi.fn(),
  runLog: vi.fn(),
}));
vi.mock('./api', () => api);

import { LinkFitPage } from './LinkFitPage';

const LANDMARKS = {
  collarLeft: { x: 90, y: 10 },
  collarRight: { x: 110, y: 10 },
  neckFront: { x: 100, y: 18 },
  shoulderLeft: { x: 75, y: 15 },
  shoulderRight: { x: 125, y: 15 },
  armpitLeft: { x: 80, y: 30 },
  armpitRight: { x: 120, y: 30 },
  hemLeft: { x: 80, y: 85 },
  hemRight: { x: 120, y: 85 },
  sleeveOuterLeft: { x: 60, y: 30 },
  sleeveInnerLeft: { x: 70, y: 38 },
  sleeveOuterRight: { x: 140, y: 30 },
  sleeveInnerRight: { x: 130, y: 38 },
};

function paste(link: string) {
  fireEvent.change(screen.getByLabelText('Product link'), { target: { value: link } });
  fireEvent.click(screen.getByRole('button', { name: 'Read' }));
}

beforeEach(() => {
  localStorage.clear();
  Object.values(api).forEach((f) => f.mockReset());
  api.runLog.mockResolvedValue({ ok: true, runs: [] });
  api.answerKey.mockResolvedValue({ ok: true, garment: null });
});

describe('LinkFitPage', () => {
  it('labels a body-chart garment as an estimate and draws every size', async () => {
    const read = bodyRead({
      photos: [{ url: 'https://img.example/flat.jpg', shows: 'shirt-alone', view: 'front', colour: 'Black' }],
      colours: [{ name: 'Black', photoUrls: ['https://img.example/flat.jpg'] }],
    });
    api.readLink.mockResolvedValue({ ok: true, read, photos: ['https://img.example/flat.jpg'], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    api.cutOut.mockResolvedValue({ ok: true, src: '/__dev/link-fit/files/0123456789abcdef/cutout.png', w: 200, h: 100, landmarks: LANDMARKS });
    render(<LinkFitPage />);
    paste('https://us.princesspolly.com/products/tee');
    expect(await screen.findByText("Estimated from Princess Polly's body chart")).toBeTruthy();
    expect(api.readLink).toHaveBeenCalledWith('https://us.princesspolly.com/products/tee', false);
    expect(await screen.findByText('Photo: Princess Polly, shown unchanged')).toBeTruthy();
    expect(api.cutOut).toHaveBeenCalledWith('https://us.princesspolly.com/products/tee', 'https://img.example/flat.jpg');
    for (const size of ['S', 'M', 'L']) expect(screen.getByRole('figure', { name: `Size ${size}` })).toBeTruthy();
  });

  it('says when there is no shirt-alone photo, and still draws the sizes', async () => {
    api.readLink.mockResolvedValue({ ok: true, read: bodyRead(), photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://us.princesspolly.com/products/tee');
    expect(await screen.findByText('No shirt-alone photo for this colour (step b will redraw one).')).toBeTruthy();
    expect(screen.getByText('Length estimated without a photo; no sleeve estimate.')).toBeTruthy();
    expect(screen.getByRole('figure', { name: 'Size M' })).toBeTruthy();
    expect(api.cutOut).not.toHaveBeenCalled();
  });

  it('says a shop blocked the read', async () => {
    api.readLink.mockResolvedValue({ ok: false, reason: 'blocked', message: 'Blocked by zara.com' } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://www.zara.com/us/en/tee-p04174639.html');
    expect(await screen.findByText('Blocked by zara.com')).toBeTruthy();
    expect(screen.queryByRole('figure')).toBeNull();
  });

  it('says a page is not a product', async () => {
    api.readLink.mockResolvedValue({ ok: false, reason: 'not-a-product', message: 'x' } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://shop.example/');
    expect(await screen.findByText("Couldn't find a product on this page")).toBeTruthy();
  });

  it('ends a non-top with "Tops only in this test."', async () => {
    api.readLink.mockResolvedValue({ ok: true, read: bodyRead({ isTop: false }), photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://shop.example/p/jeans');
    expect(await screen.findByText('Tops only in this test.')).toBeTruthy();
    expect(screen.queryByRole('figure')).toBeNull();
  });

  it('checks a Uniqlo link against Choudo\'s own reader', async () => {
    const url = 'https://www.uniqlo.com/us/en/products/E424873-000/00';
    const read = garmentRead({ brand: 'Uniqlo' });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    const same = garmentSeed(read, { url, capturedOn: '2026-11-30', colourName: 'Black' });
    api.answerKey.mockResolvedValue({ ok: true, garment: same });
    render(<LinkFitPage />);
    paste(url);
    fireEvent.click(await screen.findByRole('button', { name: "Check against Choudo's reader" }));
    expect(await screen.findByText("Matches Uniqlo's own reader")).toBeTruthy();
    expect(api.answerKey).toHaveBeenCalledWith(url);
  });

  it('offers no answer key for other shops, and shows the run log', async () => {
    api.runLog.mockResolvedValue({
      ok: true,
      runs: [{ at: '2026-11-30T10:00:00Z', url: 'https://www.zara.com/x', brand: 'zara.com', found: 'blocked', shape: 'none', photo: 'none', blocked: true, result: 'auto', note: 'Blocked by zara.com', answerKeyMismatches: null }],
    });
    api.readLink.mockResolvedValue({ ok: true, read: bodyRead(), photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    render(<LinkFitPage />);
    expect(await screen.findByRole('cell', { name: 'zara.com' })).toBeTruthy();
    paste('https://us.princesspolly.com/products/tee');
    await screen.findByText("Estimated from Princess Polly's body chart");
    expect(screen.queryByRole('button', { name: "Check against Choudo's reader" })).toBeNull();
  });

  it('keeps the photo after "Read again"', async () => {
    const read = bodyRead({
      photos: [{ url: 'https://img.example/flat.jpg', shows: 'shirt-alone', view: 'front', colour: 'Black' }],
      colours: [{ name: 'Black', photoUrls: ['https://img.example/flat.jpg'] }],
    });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    api.cutOut.mockResolvedValue({ ok: true, src: '/__dev/link-fit/files/0123456789abcdef/cutout.png', w: 200, h: 100, landmarks: LANDMARKS });
    render(<LinkFitPage />);
    paste('https://us.princesspolly.com/products/tee');
    expect(await screen.findByRole('button', { name: 'Reset to guesses' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Read again' }));
    expect(await screen.findByRole('button', { name: 'Reset to guesses' })).toBeTruthy();
    expect(api.cutOut).toHaveBeenCalledTimes(2);
  });

  it('says "Tops only in this test." for a non-top with no chart', async () => {
    api.readLink.mockResolvedValue({ ok: true, read: bodyRead({ isTop: false, chart: null }), photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://shop.example/p/jeans');
    expect(await screen.findByText('Tops only in this test.')).toBeTruthy();
    expect(screen.queryByText('No size chart found on this page.')).toBeNull();
  });

  it('says when the sizes sold do not match the chart', async () => {
    api.readLink.mockResolvedValue({ ok: true, read: bodyRead({ sizesSold: ['Small', 'Large'] }), photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://us.princesspolly.com/products/tee');
    expect(await screen.findByText("Sizes sold didn't match the chart's labels, so every chart size is drawn.")).toBeTruthy();
    expect(screen.getByRole('figure', { name: 'Size M' })).toBeTruthy();
  });

  it('says when code read the chest as flat because the page did not say', async () => {
    const base = garmentRead();
    const read = { ...base, chart: { ...base.chart!, girthInferred: 'every chest is under 65 cm' } };
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://example.com/products/tee');
    expect(await screen.findByText(/girth flat \(worked out by code: every chest is under 65 cm\)/)).toBeTruthy();
  });
});
