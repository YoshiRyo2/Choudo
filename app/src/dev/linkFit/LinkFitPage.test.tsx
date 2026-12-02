// @vitest-environment jsdom
import '../../ui/test/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import type { SeedGarment } from '@choudo/core/domain/garments/types';
import type { AnswerKeyReply, ModelPhotoReply, ReadReply, TagsReply } from './replies';
import { garmentSeed } from './toGarment';
import { bodyRead, garmentRead } from './testReads';

const api = vi.hoisted(() => ({
  readLink: vi.fn(),
  cutOut: vi.fn(),
  cutModelPhoto: vi.fn(),
  logRun: vi.fn(),
  answerKey: vi.fn(),
  runLog: vi.fn(),
  tags: vi.fn(),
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
  api.tags.mockResolvedValue({ ok: true, tags: {}, pending: 0, localModel: 'used' } satisfies TagsReply);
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

  it("checks the generic code reader against Choudo's Uniqlo reader", async () => {
    const url = 'https://www.uniqlo.com/us/en/products/E424873-000/00';
    const read = garmentRead({ brand: 'Uniqlo', readBy: 'uniqlo' });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    const same = garmentSeed(read, { url, capturedOn: '2026-11-30', colourName: 'Black' }) as SeedGarment;
    api.answerKey.mockResolvedValue({ ok: true, garment: same, codeRead: garmentRead({ brand: 'Uniqlo', readBy: 'code' }), skipped: [] } satisfies AnswerKeyReply);
    render(<LinkFitPage />);
    paste(url);
    fireEvent.click(await screen.findByRole('button', { name: "Check against Choudo's reader" }));
    expect(await screen.findByText("Code reader vs Choudo's Uniqlo reader: matches")).toBeTruthy();
    expect(api.answerKey).toHaveBeenCalledWith(url);
  });

  it('compares every chart size, even one the page shows out of stock', async () => {
    const url = 'https://www.uniqlo.com/us/en/products/E424873-000/00';
    const read = garmentRead({ brand: 'Uniqlo', readBy: 'uniqlo' });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    const same = garmentSeed(read, { url, capturedOn: '2026-11-30', colourName: 'Black' }) as SeedGarment;
    const inStock = read.chart!.rows.slice(1).map((r) => r.size);
    api.answerKey.mockResolvedValue({ ok: true, garment: same, codeRead: garmentRead({ brand: 'Uniqlo', readBy: 'code', sizesSold: inStock }), skipped: [] } satisfies AnswerKeyReply);
    render(<LinkFitPage />);
    paste(url);
    fireEvent.click(await screen.findByRole('button', { name: "Check against Choudo's reader" }));
    expect(await screen.findByText("Code reader vs Choudo's Uniqlo reader: matches")).toBeTruthy();
  });

  it("lists where the code reader differs, or that it found no chart", async () => {
    const url = 'https://www.uniqlo.com/us/en/products/E424873-000/00';
    const read = garmentRead({ brand: 'Uniqlo' });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    const choudo = garmentSeed(read, { url, capturedOn: '2026-11-30', colourName: 'Black' }) as SeedGarment;
    const base = garmentRead();
    const off = { ...base, chart: { ...base.chart!, rows: base.chart!.rows.map((r) => ({ ...r, values: { ...r.values, chest: { ...r.values.chest!, value: r.values.chest!.value + 2 } } })) } };
    api.answerKey.mockResolvedValueOnce({ ok: true, garment: choudo, codeRead: off, skipped: [] } satisfies AnswerKeyReply);
    render(<LinkFitPage />);
    paste(url);
    fireEvent.click(await screen.findByRole('button', { name: "Check against Choudo's reader" }));
    expect(await screen.findByText(/Code reader vs Choudo's Uniqlo reader \(cm, girths flat\)/)).toBeTruthy();
    api.answerKey.mockResolvedValueOnce({ ok: true, garment: choudo, codeRead: null, skipped: [{ where: 'size-guide', reason: 'unit unknown' }] } satisfies AnswerKeyReply);
    fireEvent.click(screen.getByRole('button', { name: "Check against Choudo's reader" }));
    expect(await screen.findByText('The code reader found no size chart (size guide table: unit unknown).')).toBeTruthy();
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

  it("never warps a worn photo unless Ryo says so, and logs it as forced", async () => {
    const read = bodyRead({
      photos: [{ url: 'https://img.example/worn.jpg', shows: 'worn', view: 'front', colour: 'Black' }],
      colours: [{ name: 'Black', photoUrls: ['https://img.example/worn.jpg'] }],
      readBy: 'code',
    });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    api.cutOut.mockResolvedValue({ ok: true, src: '/__dev/link-fit/files/0123456789abcdef/cutout.png', w: 200, h: 100, landmarks: LANDMARKS });
    api.logRun.mockResolvedValue({ ok: true });
    render(<LinkFitPage />);
    paste('https://us.princesspolly.com/products/tee');
    fireEvent.click(await screen.findByRole('button', { name: 'Photo 1' }));
    expect(await screen.findByText("This photo isn't the shirt by itself, so it isn't warped (step b will redraw one).")).toBeTruthy();
    expect(api.cutOut).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Warp it anyway' }));
    expect(await screen.findByRole('button', { name: 'Reset to guesses' })).toBeTruthy();
    expect(api.cutOut).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Log this run' }));
    await vi.waitFor(() => expect(api.logRun).toHaveBeenCalled());
    expect(api.logRun.mock.calls[0]![0]).toMatchObject({ photo: 'forced', readBy: 'code' });
  });

  describe('a model photo, cut down to the top', () => {
    const WORN = 'https://img.example/worn.jpg';
    const URL = 'https://us.princesspolly.com/products/tee';
    const wornRead = (over: Parameters<typeof bodyRead>[0] = {}) =>
      bodyRead({
        photos: [{ url: WORN, shows: 'worn', view: 'front', colour: 'Black' }],
        colours: [{ name: 'Black', photoUrls: [WORN] }],
        readBy: 'code',
        ...over,
      });
    const modelOk: ModelPhotoReply = { ok: true, src: '/__dev/link-fit/files/fedcba9876543210/cutout.png', w: 200, h: 100, landmarks: LANDMARKS, filledPct: 6 };

    async function openWorn(read = wornRead()) {
      api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
      render(<LinkFitPage />);
      paste(URL);
      fireEvent.click(await screen.findByRole('button', { name: 'Photo 1' }));
      await screen.findByText("This photo isn't the shirt by itself, so it isn't warped (step b will redraw one).");
    }

    it('offers to cut the top out before "Warp it anyway"', async () => {
      await openWorn();
      const names = screen.getAllByRole('button').map((b) => b.textContent);
      const cut = names.indexOf('Cut the top out of this photo');
      expect(cut).toBeGreaterThanOrEqual(0);
      expect(cut).toBeLessThan(names.indexOf('Warp it anyway'));
    });

    it('cuts the top out through its own route, says how much was filled in, and offers the points', async () => {
      let answer: (r: ModelPhotoReply) => void = () => {};
      api.cutModelPhoto.mockReturnValue(new Promise<ModelPhotoReply>((r) => (answer = r)));
      await openWorn();
      fireEvent.click(screen.getByRole('button', { name: 'Cut the top out of this photo' }));
      expect(await screen.findByText('Cutting out the top… (first time: downloading two models, ~320 MB)')).toBeTruthy();
      await act(async () => answer(modelOk));
      expect(await screen.findByText('Filled in: 6% (hidden by hair or hands)')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Reset to guesses' })).toBeTruthy();
      expect(api.cutModelPhoto).toHaveBeenCalledTimes(1);
      expect(api.cutModelPhoto).toHaveBeenCalledWith(URL, WORN);
      expect(api.cutOut).not.toHaveBeenCalled();
      expect(screen.queryByText('Cutting out the top… (first time: downloading two models, ~320 MB)')).toBeNull();
    });

    it('says why a photo was refused, and offers no points', async () => {
      api.cutModelPhoto.mockResolvedValue({
        ok: false,
        reason: 'refused',
        message: 'Too much of the top is hidden in this photo (31% would be filled in). Pick another photo.',
        pct: 31.2,
      } satisfies ModelPhotoReply);
      await openWorn();
      fireEvent.click(screen.getByRole('button', { name: 'Cut the top out of this photo' }));
      expect(await screen.findByText('Too much of the top is hidden in this photo (31% would be filled in). Pick another photo.')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Reset to guesses' })).toBeNull();
      expect(screen.getByRole('figure', { name: 'Size M' })).toBeTruthy();
    });

    it('says when there is no top in the photo', async () => {
      api.cutModelPhoto.mockResolvedValue({ ok: false, reason: 'no-top', message: 'No top found in this photo.' } satisfies ModelPhotoReply);
      await openWorn();
      fireEvent.click(screen.getByRole('button', { name: 'Cut the top out of this photo' }));
      expect(await screen.findByText('No top found in this photo.')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Reset to guesses' })).toBeNull();
    });

    it('offers no cut for a sleeveless top', async () => {
      await openWorn(wornRead({ sleeve: 'none' }));
      expect(screen.queryByRole('button', { name: 'Cut the top out of this photo' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Warp it anyway' })).toBeTruthy();
    });

    it('logs the run as from a model photo, with how much was filled in', async () => {
      api.cutModelPhoto.mockResolvedValue(modelOk);
      api.logRun.mockResolvedValue({ ok: true });
      await openWorn();
      fireEvent.click(screen.getByRole('button', { name: 'Cut the top out of this photo' }));
      await screen.findByRole('button', { name: 'Reset to guesses' });
      fireEvent.click(screen.getByRole('button', { name: 'Log this run' }));
      await vi.waitFor(() => expect(api.logRun).toHaveBeenCalled());
      expect(api.logRun.mock.calls[0]![0]).toMatchObject({ photo: 'from-model', filledPct: 6 });
    });

    it('"Warp it anyway" after a model cut warps the whole photo instead', async () => {
      api.cutModelPhoto.mockResolvedValue(modelOk);
      api.cutOut.mockResolvedValue({ ok: true, src: '/__dev/link-fit/files/0123456789abcdef/cutout.png', w: 200, h: 100, landmarks: LANDMARKS });
      api.logRun.mockResolvedValue({ ok: true });
      await openWorn();
      fireEvent.click(screen.getByRole('button', { name: 'Cut the top out of this photo' }));
      await screen.findByText('Filled in: 6% (hidden by hair or hands)');
      fireEvent.click(screen.getByRole('button', { name: 'Warp it anyway' }));
      await vi.waitFor(() => expect(api.cutOut).toHaveBeenCalledTimes(1));
      await screen.findByRole('button', { name: 'Reset to guesses' });
      expect(screen.queryByText('Filled in: 6% (hidden by hair or hands)')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Log this run' }));
      await vi.waitFor(() => expect(api.logRun).toHaveBeenCalled());
      expect(api.logRun.mock.calls[0]![0]).toMatchObject({ photo: 'forced', filledPct: null });
    });

    it('"This is the shirt by itself" after a model cut warps the whole photo instead', async () => {
      api.cutModelPhoto.mockResolvedValue(modelOk);
      api.cutOut.mockResolvedValue({ ok: true, src: '/__dev/link-fit/files/0123456789abcdef/cutout.png', w: 200, h: 100, landmarks: LANDMARKS });
      api.logRun.mockResolvedValue({ ok: true });
      await openWorn();
      fireEvent.click(screen.getByRole('button', { name: 'Cut the top out of this photo' }));
      await screen.findByText('Filled in: 6% (hidden by hair or hands)');
      fireEvent.click(screen.getByRole('button', { name: 'This is the shirt by itself' }));
      await vi.waitFor(() => expect(api.cutOut).toHaveBeenCalledTimes(1));
      await screen.findByRole('button', { name: 'Reset to guesses' });
      expect(screen.queryByText('Filled in: 6% (hidden by hair or hands)')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Log this run' }));
      await vi.waitFor(() => expect(api.logRun).toHaveBeenCalled());
      expect(api.logRun.mock.calls[0]![0]).toMatchObject({ photo: 'shirt-alone', filledPct: null });
    });
  });

  it('remembers a photo Ryo marks as the shirt by itself, and warps it', async () => {
    const read = bodyRead({
      photos: [{ url: 'https://img.example/worn.jpg', shows: 'worn', view: 'front', colour: 'Black' }],
      colours: [{ name: 'Black', photoUrls: ['https://img.example/worn.jpg'] }],
    });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    api.cutOut.mockResolvedValue({ ok: true, src: '/__dev/link-fit/files/0123456789abcdef/cutout.png', w: 200, h: 100, landmarks: LANDMARKS });
    render(<LinkFitPage />);
    paste('https://us.princesspolly.com/products/tee');
    fireEvent.click(await screen.findByRole('button', { name: 'Photo 1' }));
    fireEvent.click(await screen.findByRole('button', { name: 'This is the shirt by itself' }));
    expect(await screen.findByRole('button', { name: 'Reset to guesses' })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem('choudo.linkfit.alone.v1')!)).toEqual({ 'https://img.example/worn.jpg': 'shirt-alone' });
  });

  it('says who read the page, which tables it skipped, and when the local model is off', async () => {
    const base = garmentRead({ readBy: 'code' });
    const read = { ...base, chart: { ...base.chart!, readBy: 'code' as const } };
    api.readLink.mockResolvedValue({
      ok: true,
      read,
      photos: [],
      skipped: [{ where: 'size-guide', reason: 'unit unknown' }],
      localModel: 'off',
    } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://example.com/products/tee');
    expect(await screen.findByText('Read by code')).toBeTruthy();
    expect(screen.getByText("Local model off (Ollama isn't running)")).toBeTruthy();
    expect(screen.getByText('size guide table: unit unknown')).toBeTruthy();
  });

  it('keeps the code read and says why when the local model failed', async () => {
    api.readLink.mockResolvedValue({
      ok: true,
      read: garmentRead({ chart: null }),
      photos: [],
      skipped: [],
      localModel: 'failed',
      localModelError: 'The local model answered 400',
    } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://example.com/products/tee');
    expect(await screen.findByText('Local model failed (The local model answered 400), so this is what code read alone.')).toBeTruthy();
  });

  it('says there is no size chart and lists the table it skipped', async () => {
    api.readLink.mockResolvedValue({
      ok: true,
      read: garmentRead({ chart: null }),
      photos: [],
      skipped: [{ where: 'page', reason: 'unit unknown' }],
      localModel: 'off',
    } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://example.com/products/tee');
    expect(await screen.findByText('No size chart found on this page.')).toBeTruthy();
    expect(screen.getByText('page table: unit unknown')).toBeTruthy();
  });

  it('lists the size-guide buttons it tried when there is no size chart', async () => {
    api.readLink.mockResolvedValue({
      ok: true,
      read: garmentRead({ chart: null }),
      photos: [],
      skipped: [],
      sizeGuideTried: [{ text: 'Related items', kept: false }],
      localModel: 'off',
    } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://example.com/products/tee');
    expect(await screen.findByText('No size chart found on this page.')).toBeTruthy();
    expect(screen.getByText('Size-guide buttons tried: Related items (not a size guide)')).toBeTruthy();
  });

  it('draws old run-log lines that have no reader', async () => {
    api.runLog.mockResolvedValue({
      ok: true,
      runs: [
        { at: '2026-11-30T10:00:00Z', url: 'https://x', brand: 'old.com', found: 'product', shape: 'real', photo: 'none', blocked: false, result: 'auto', note: '', answerKeyMismatches: null },
        { at: '2026-11-30T11:00:00Z', url: 'https://y', brand: 'new.com', found: 'product', shape: 'real', photo: 'forced', blocked: false, result: 'auto', note: '', answerKeyMismatches: null, readBy: 'local-model' },
      ],
    });
    render(<LinkFitPage />);
    expect(await screen.findByRole('cell', { name: 'old.com' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'local-model' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'forced' })).toBeTruthy();
  });

  it('draws a run warped from a model photo with how much was filled in', async () => {
    api.runLog.mockResolvedValue({
      ok: true,
      runs: [
        { at: '2026-12-01T10:00:00Z', url: 'https://z', brand: 'z.com', found: 'product', shape: 'real', photo: 'from-model', blocked: false, result: 'looked right', note: '', answerKeyMismatches: null, readBy: 'code', filledPct: 6.2 },
      ],
    });
    render(<LinkFitPage />);
    expect(await screen.findByRole('cell', { name: 'from-model, 6% filled' })).toBeTruthy();
  });

  describe('photo tags, after the read', () => {
    const PHOTO = 'https://img.example/a.jpg';
    const readReply = (): ReadReply => ({ ok: true, read: bodyRead({ photos: [], colours: [] }), photos: [PHOTO, 'https://img.example/b.jpg'], skipped: [], localModel: 'not-needed' });

    it('asks for tags until none are left, then says the photos are tagged', async () => {
      api.readLink.mockResolvedValue(readReply());
      api.tags
        .mockResolvedValueOnce({ ok: true, tags: { [PHOTO]: 'worn' }, pending: 2, localModel: 'used' } satisfies TagsReply)
        .mockResolvedValueOnce({ ok: true, tags: { [PHOTO]: 'worn', 'https://img.example/b.jpg': 'other' }, pending: 0, localModel: 'used' } satisfies TagsReply);
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      expect(await screen.findByText('Photos tagged')).toBeTruthy();
      expect(api.tags).toHaveBeenCalledTimes(2);
      expect(api.tags).toHaveBeenCalledWith('https://us.princesspolly.com/products/tee');
    });

    it('shows how many are left while it tags', async () => {
      api.readLink.mockResolvedValue(readReply());
      api.tags.mockResolvedValueOnce({ ok: true, tags: { [PHOTO]: 'worn' }, pending: 2, localModel: 'used' } satisfies TagsReply).mockReturnValueOnce(new Promise(() => {}));
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      expect(await screen.findByText('Tagging photos… 2 left')).toBeTruthy();
    });

    it('asks once and stops when the local model is off', async () => {
      api.readLink.mockResolvedValue(readReply());
      api.tags.mockResolvedValue({ ok: true, tags: {}, pending: 5, localModel: 'off' } satisfies TagsReply);
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      expect(await screen.findByText("Local model off (Ollama isn't running)")).toBeTruthy();
      await new Promise((r) => setTimeout(r, 20));
      expect(api.tags).toHaveBeenCalledTimes(1);
    });

    it('says tagging stopped, and why, when a tags call fails', async () => {
      api.readLink.mockResolvedValue(readReply());
      api.tags
        .mockResolvedValueOnce({ ok: true, tags: { [PHOTO]: 'worn' }, pending: 2, localModel: 'used' } satisfies TagsReply)
        .mockResolvedValueOnce({ ok: false, reason: 'error', message: 'Read this link first.' } satisfies TagsReply);
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      expect(await screen.findByText('Tagging stopped, 2 left: Read this link first.')).toBeTruthy();
      expect(screen.queryByText('Tagging photos… 2 left')).toBeNull();
    });

    it('says tagging stopped when a call makes no progress', async () => {
      api.readLink.mockResolvedValue(readReply());
      api.tags.mockResolvedValue({ ok: true, tags: { [PHOTO]: 'worn' }, pending: 2, localModel: 'used' } satisfies TagsReply);
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      expect(await screen.findByText('Tagging stopped, 2 left')).toBeTruthy();
    });

    it('stops when a call makes no progress', async () => {
      api.readLink.mockResolvedValue(readReply());
      api.tags.mockResolvedValue({ ok: true, tags: { [PHOTO]: 'worn' }, pending: 2, localModel: 'used' } satisfies TagsReply);
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      await vi.waitFor(() => expect(api.tags).toHaveBeenCalledTimes(2));
      await new Promise((r) => setTimeout(r, 20));
      expect(api.tags).toHaveBeenCalledTimes(2);
    });

    it('lets a tagged page photo be warped as the shirt by itself', async () => {
      api.readLink.mockResolvedValue(readReply());
      api.tags.mockResolvedValue({ ok: true, tags: { [PHOTO]: 'shirt-alone' }, pending: 0, localModel: 'used' } satisfies TagsReply);
      api.cutOut.mockResolvedValue({ ok: true, src: '/__dev/link-fit/files/0123456789abcdef/cutout.png', w: 200, h: 100, landmarks: LANDMARKS });
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      await screen.findByText('Photos tagged');
      expect(await screen.findByRole('button', { name: 'Reset to guesses' })).toBeTruthy();
      expect(api.cutOut).toHaveBeenCalledWith('https://us.princesspolly.com/products/tee', PHOTO);
    });
  });

  it("shows a brand's one-size garment measurements under its body chart", async () => {
    const read = bodyRead({
      brand: 'Abercrombie',
      garmentSample: { size: 'S', unit: 'in', values: { length: { value: 24, range: null, source: '24.00"', from: 'text' } } },
    });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    render(<LinkFitPage />);
    paste('https://www.abercrombie.com/shop/us/p/tee');
    expect(await screen.findByText('Measured by Abercrombie (size S only)')).toBeTruthy();
    expect(screen.getByText('length 24 in')).toBeTruthy();
  });

  it("offers a shirt-alone photo of no confirmed colour in its own row, warps it when chosen, and logs it so", async () => {
    const read = bodyRead({
      colours: [
        { name: 'Black', photoUrls: ['https://img.example/black-worn.jpg'] },
        { name: 'Olive', photoUrls: [] },
      ],
      photos: [
        { url: 'https://img.example/black-worn.jpg', shows: 'worn', view: 'front', colour: 'Black' },
        { url: 'https://img.example/flat.jpg', shows: 'shirt-alone', view: 'other', colour: null },
      ],
    });
    api.readLink.mockResolvedValue({ ok: true, read, photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
    api.cutOut.mockResolvedValue({ ok: true, src: '/__dev/link-fit/files/0123456789abcdef/cutout.png', w: 200, h: 100, landmarks: LANDMARKS });
    api.logRun.mockResolvedValue({ ok: true });
    render(<LinkFitPage />);
    paste('https://us.princesspolly.com/products/tee');
    expect(await screen.findByText('Shirt by itself, colour not confirmed')).toBeTruthy();
    expect(api.cutOut).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Unconfirmed photo 1' }));
    expect(await screen.findByRole('button', { name: 'Reset to guesses' })).toBeTruthy();
    expect(api.cutOut).toHaveBeenCalledWith('https://us.princesspolly.com/products/tee', 'https://img.example/flat.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Log this run' }));
    await vi.waitFor(() => expect(api.logRun).toHaveBeenCalled());
    expect(api.logRun.mock.calls[0]![0]).toMatchObject({ photo: 'colour-unconfirmed' });
  });

  describe('while reading, and the body', () => {
    afterEach(() => vi.useRealTimers());

    it('counts the seconds a read has been out', async () => {
      vi.useFakeTimers();
      api.readLink.mockReturnValue(new Promise(() => {}));
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      await act(async () => {
        vi.advanceTimersByTime(3000);
      });
      expect(screen.getByText('Reading… 3 s')).toBeTruthy();
    });

    it('lets Ryo type a weight with two decimals', async () => {
      api.readLink.mockResolvedValue({ ok: true, read: bodyRead(), photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      const weight = (await screen.findByLabelText('Weight kg')) as HTMLInputElement;
      fireEvent.change(weight, { target: { value: '68.04' } });
      expect(weight.value).toBe('68.04');
    });

    it('shows a stored height and weight to one decimal', async () => {
      localStorage.setItem(STORAGE_KEYS.body, JSON.stringify({ heightCm: 172.72, weightKg: 68.0388555, bodyType: 'womens' }));
      api.readLink.mockResolvedValue({ ok: true, read: bodyRead(), photos: [], skipped: [], localModel: 'not-needed' } satisfies ReadReply);
      render(<LinkFitPage />);
      paste('https://us.princesspolly.com/products/tee');
      expect(((await screen.findByLabelText('Weight kg')) as HTMLInputElement).value).toBe('68');
      expect((screen.getByLabelText('Height cm') as HTMLInputElement).value).toBe('172.7');
    });
  });
});
