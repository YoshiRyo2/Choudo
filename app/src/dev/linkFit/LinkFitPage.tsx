import { useEffect, useMemo, useRef, useState } from 'react';
import { estimateBody, type BodyInput } from '@choudo/core/domain/body';
import type { BodyType } from '@choudo/core/domain/body/types';
import { fitGarment } from '@choudo/core/domain/fit';
import { templateOf } from '@choudo/core/domain/garments';
import type { Garment, SeedGarment } from '@choudo/core/domain/garments/types';
import { parseProductLink, readyFetchedGarment } from '@choudo/core/domain/links';
import { fullBody } from '@choudo/core/domain/sizes';
import { GRADE_BADGE, summarize } from '@choudo/core/ui-logic/fitText';
import { isBodyRecord, STORAGE_KEYS } from '@choudo/core/ui-logic/state/stored';
import { Mannequin } from '../../ui/components/Mannequin/Mannequin';
import type { Landmarks } from '../landmarks/suggest';
import * as api from './api';
import { completePoints, fallbackPoints, galleryFor, MARKS_KEY, photoTag, pickPhoto, unconfirmedPhotos, type PhotoMarks } from './gallery';
import { compareSizes, type SizeMismatch } from './compare';
import {
  blockedText,
  LOCAL_MODEL_OFF,
  readingFor,
  PHOTOS_TAGGED,
  taggingLeft,
  taggingStopped,
  localModelFailed,
  NO_CHART,
  sizeGuideTriedLine,
  NO_FLAT_PHOTO,
  NO_PHOTO_LENGTH,
  NOT_A_PRODUCT,
  NOT_ALONE_PHOTO,
  CUT_TOP_BUTTON,
  CUTTING_TOP,
  filledLine,
  COLOUR_UNCONFIRMED,
  photoCredit,
  RATIO_WARNING,
  readByLabel,
  sampleLabel,
  droppedReasonLabel,
  shapeLabel,
  cutLabel,
  NO_SLEEVELESS_PHOTO,
} from './labels';
import { PointEditor } from './PointEditor';
import { NO_PHOTO_RATIOS, photoRatios, ratioCheck, ratioWarning } from './proportions';
import { siteName } from './readerPrompt';
import { RUN_RESULTS, type ModelPhotoReply, type PhotoReply, type ReadReply, type RunEntry, type RunResult, type TagsReply } from './replies';
import { keepTagging, withTags } from './tagQueue';
import { estimatedSeed, garmentSeed, soldSizesMatch, TOPS_ONLY } from './toGarment';
import type { ChartKey, CheckedRead, ReadBy } from './types';
import { CHART_KEYS } from './types';

/**
 * Dev only (/dev/link-fit): paste a top's product link from almost any brand and see
 * its own photo on the mannequin at every size sold, its shape from the brand's
 * numbers (or estimated from its body chart, and labelled so). Never built.
 * The body entered here stays in this page: the server only ever gets links.
 */

const oneDecimal = (x: number) => Math.round(x * 10) / 10;

const DEFAULT_BODY: BodyInput = { heightCm: 165, weightKg: 60, bodyType: 'womens' };

function storedBody(): BodyInput {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORAGE_KEYS.body) ?? 'null');
    const body = isBodyRecord(v) ? fullBody(v) : null;
    // A pound-converted weight (68.0388555 kg) is shown to one decimal; what Ryo types is kept as typed.
    return body ? { ...body, heightCm: oneDecimal(body.heightCm), weightKg: oneDecimal(body.weightKg) } : DEFAULT_BODY;
  } catch {
    return DEFAULT_BODY;
  }
}

const pointsStoreKey = (src: string) => `choudo.linkfit.points.${src.split('/').slice(-2, -1)[0] ?? src}`;

function loadPoints(src: string): Landmarks | null {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(pointsStoreKey(src)) ?? 'null');
    return completePoints(v as Partial<Landmarks>) ? (v as Landmarks) : null;
  } catch {
    return null;
  }
}

function savePoints(src: string, points: Landmarks) {
  try {
    localStorage.setItem(pointsStoreKey(src), JSON.stringify(points));
  } catch {
    /* private window: the points just aren't kept */
  }
}

function loadMarks(): PhotoMarks {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(MARKS_KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as PhotoMarks) : {};
  } catch {
    return {};
  }
}

function saveMarks(marks: PhotoMarks) {
  try {
    localStorage.setItem(MARKS_KEY, JSON.stringify(marks));
  } catch {
    /* private window: the mark just isn't kept */
  }
}

type Built = { error: string } | { seed: SeedGarment; garment: Garment; ratioRows: { size: string; chartRatio: number; diff: number }[] };

const today = () => new Date().toISOString().slice(0, 10);
const sleeveOf = (read: CheckedRead) => (read.sleeve === 'long' || (!read.sleeve && read.garmentType === 'long-sleeve-tee') ? 'long' : 'short');

export function LinkFitPage() {
  const [link, setLink] = useState('');
  const [readFor, setReadFor] = useState('');
  const [loading, setLoading] = useState(false);
  const [reply, setReply] = useState<ReadReply | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [colour, setColour] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [cut, setCut] = useState<PhotoReply | null>(null);
  const [cutting, setCutting] = useState(false);
  const [points, setPoints] = useState<Landmarks | null>(null);
  const [body, setBody] = useState<BodyInput>(storedBody);
  const [runs, setRuns] = useState<RunEntry[]>([]);
  const [mismatches, setMismatches] = useState<number | null>(null);
  const [marks, setMarks] = useState<PhotoMarks>(loadMarks);
  /** A photo that isn't the shirt by itself, warped this once because Ryo said so. */
  const [forced, setForced] = useState<string | null>(null);
  // The photo whose top Ryo asked to cut out of a model photo (its own route and cache).
  const [fromModel, setFromModel] = useState<string | null>(null);
  const [modelReply, setModelReply] = useState<ModelPhotoReply | null>(null);
  /** The last photo-tags reply for this read (the tags route, asked again until done). */
  /** Seconds the read has been out, counted while it is. */
  const [seconds, setSeconds] = useState(0);
  /** Tagging stopped before every photo was tagged: why, when a call failed. */
  const [tagStop, setTagStop] = useState<{ why: string | null } | null>(null);
  const [tagged, setTagged] = useState<Extract<TagsReply, { ok: true }> | null>(null);
  /** Ryo chose a photo or a colour: tags arriving later don't change the photo. */
  const [chose, setChose] = useState(false);
  const linkNow = useRef(link);
  linkNow.current = link;

  const refreshRuns = () =>
    api
      .runLog()
      .then((r) => r.ok && setRuns(r.runs))
      .catch(() => {});
  useEffect(() => {
    void refreshRuns();
  }, []);

  // The read with the local model's photo tags on it, as they arrive.
  const read = useMemo(() => (reply?.ok ? (tagged ? withTags(reply.read, tagged.tags) : reply.read) : null), [reply, tagged]);

  async function submit(fresh = false) {
    const url = link.trim();
    if (!url) return;
    setLoading(true);
    setFailed(null);
    setReply(null);
    setCut(null);
    setPoints(null);
    setMismatches(null);
    setPhotoUrl(null);
    setForced(null);
    setFromModel(null);
    setTagged(null);
    setTagStop(null);
    setChose(false);
    setReadFor(url);
    try {
      const r = await api.readLink(url, fresh);
      setReply(r);
      if (r.ok) {
        const first = r.read.colours[0]?.name ?? null;
        setColour(first);
        setPhotoUrl(pickPhoto(r.read, first, marks));
      }
    } catch (e) {
      setFailed(`The dev server didn't answer: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
      void refreshRuns();
    }
  }

  useEffect(() => {
    if (!loading) return;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [loading]);

  // After a read, ask for photo tags a few at a time until none are left, the local
  // model is off, or a call makes no progress. A new read or a changed link stops it.
  useEffect(() => {
    if (!reply?.ok || !readFor) return;
    let live = true;
    const still = () => live && linkNow.current.trim() === readFor;
    void (async () => {
      let last: Extract<TagsReply, { ok: true }> | null = null;
      while (still()) {
        const next = await api.tags(readFor).catch((): TagsReply | null => null);
        if (!still()) return;
        if (!next?.ok) {
          setTagStop({ why: next ? next.message : "The dev server didn't answer" });
          return;
        }
        setTagged(next);
        if (!keepTagging(last, next)) {
          if (next.pending > 0 && next.localModel === 'used') setTagStop({ why: null });
          return;
        }
        last = next;
      }
    })();
    return () => {
      live = false;
    };
  }, [reply, readFor]);

  // Tags can turn up a shirt-alone photo: start from it, unless Ryo already chose.
  useEffect(() => {
    if (!tagged || chose || photoUrl || !read) return;
    const pick = pickPhoto(read, colour, marks);
    if (pick) setPhotoUrl(pick);
  }, [tagged]); // only when tags arrive: a choice Ryo made since stands

  // Only the shirt by itself is warped: by the read's tag or Ryo's mark, or forced once.
  const tag = read && photoUrl ? photoTag(read, photoUrl, marks) : null;
  const warpable = photoUrl !== null && (tag === 'shirt-alone' || forced === photoUrl);

  // The top cut out of a model photo, when Ryo asked for it for this photo; else the whole photo, when it's warpable.
  const modelCut = photoUrl !== null && fromModel === photoUrl;

  // Cut out the chosen photo (the server caches each kind of cut-out apart).
  useEffect(() => {
    setCut(null);
    setPoints(null);
    setModelReply(null);
    if (!photoUrl || !readFor || (!warpable && !modelCut)) return;
    let live = true;
    setCutting(true);
    const cutting: Promise<PhotoReply> = modelCut
      ? api.cutModelPhoto(readFor, photoUrl).then((m): PhotoReply => {
          if (live) setModelReply(m);
          return m.ok ? { ok: true, src: m.src, w: m.w, h: m.h, landmarks: m.landmarks } : { ok: false, reason: 'error', message: m.message };
        })
      : api.cutOut(readFor, photoUrl);
    cutting
      .then((c) => {
        if (!live) return;
        setCut(c);
        if (c.ok) setPoints(loadPoints(c.src) ?? c.landmarks ?? fallbackPoints(c.w, c.h));
      })
      .catch((e: unknown) => live && setCut({ ok: false, reason: 'error', message: String(e) }))
      .finally(() => live && setCutting(false));
    return () => {
      live = false;
    };
  }, [photoUrl, readFor, warpable, modelCut]);

  const cutOk = cut?.ok ? cut : null;
  const photoPoints = cutOk && completePoints(points) ? points : null;

  const built = useMemo((): Built | null => {
    if (!read) return null;
    if (!read.isTop) return { error: TOPS_ONLY };
    if (!read.chart) return null;
    const ctx = { url: readFor, capturedOn: today(), colourName: colour };
    const ratios = photoPoints ? photoRatios(photoPoints, sleeveOf(read)) : NO_PHOTO_RATIOS;
    const seed: SeedGarment | { error: string } = read.chart.kind === 'body' ? estimatedSeed(read, ratios, ctx) : garmentSeed(read, ctx);
    if ('error' in seed) return { error: seed.error };
    const ready = readyFetchedGarment(seed);
    if (!ready) return { error: "Core didn't accept this garment (npm run data:check rules)." };
    // A sleeveless top isn't warped yet: a photo's points always include the sleeve corners.
    const garment: Garment =
      cutOk && photoPoints && ready.sleeve !== 'none'
        ? { ...ready, image: { file: cutOk.src.replace(/^\//, ''), licence: 'local-only', photographedSize: null, landmarks: photoPoints } }
        : ready;
    const ratioRows = photoPoints ? ratioCheck(photoRatios(photoPoints, sleeveOf(read)), seed) : [];
    return { seed, garment, ratioRows };
  }, [read, readFor, colour, cutOk, photoPoints]);

  const model = useMemo(() => estimateBody(body), [body]);
  const hasFlat = read ? pickPhoto(read, colour, marks) !== null : false;
  const readBy: ReadBy | null = read?.chart?.readBy ?? read?.readBy ?? null;
  // Shirt-alone photos of no named colour: offered apart, never picked for Ryo.
  const unconfirmed = read ? unconfirmedPhotos(read, colour, marks) : [];
  const runPhoto: RunEntry['photo'] = !photoPoints ? 'none' : modelCut ? 'from-model' : tag !== 'shirt-alone' ? 'forced' : photoUrl && unconfirmed.includes(photoUrl) ? 'colour-unconfirmed' : 'shirt-alone';
  const filledPct = modelCut && modelReply?.ok && photoPoints ? modelReply.filledPct : null;
  // A refusal (too much hidden, no top) says why in its own words; anything else failed.
  const refusal = modelCut && modelReply && !modelReply.ok && modelReply.reason !== 'error' ? modelReply.message : null;
  const markAlone = (url: string) => {
    const next = { ...marks, [url]: 'shirt-alone' as const };
    // The shirt by itself is cut out whole, never through the model-photo route.
    if (fromModel === url) setFromModel(null);
    setMarks(next);
    saveMarks(next);
  };

  return (
    <main className="linkfit">
      <h1>Link-fit test</h1>
      <p className="linkfit-note">Dev only. The link goes to the brand; your body stays on this laptop.</p>
      <form
        className="linkfit-link"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          type="url"
          aria-label="Product link"
          placeholder="Paste a product link (a top, any brand)"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
        <button type="submit" disabled={loading}>
          Read
        </button>
        {reply && (
          <button type="button" disabled={loading} onClick={() => void submit(true)}>
            Read again
          </button>
        )}
      </form>

      {loading && <p className="linkfit-status">{readingFor(seconds)}</p>}
      {failed && <p className="linkfit-error">{failed}</p>}
      {reply && !reply.ok && (
        <p className="linkfit-error">
          {reply.reason === 'blocked' ? blockedText(siteName(readFor)) : reply.reason === 'not-a-product' ? NOT_A_PRODUCT : reply.message}
        </p>
      )}

      {read && (
        <>
          <section className="linkfit-summary">
            <h2>
              {read.brand} · {read.name}
            </h2>
            {read.isTop && !read.chart && <p className="linkfit-error">{NO_CHART}</p>}
            {!read.chart && reply?.ok && (reply.sizeGuideTried?.length ?? 0) > 0 && <p className="linkfit-note">{sizeGuideTriedLine(reply.sizeGuideTried!)}</p>}
            {((reply?.ok && reply.localModel === 'off') || tagged?.localModel === 'off') && <p className="linkfit-warn">{LOCAL_MODEL_OFF}</p>}
            {tagStop ? (
              <p className="linkfit-warn">{taggingStopped(tagged?.pending ?? null, tagStop.why)}</p>
            ) : (
              tagged?.localModel === 'used' && <p className="linkfit-status">{tagged.pending > 0 ? taggingLeft(tagged.pending) : PHOTOS_TAGGED}</p>
            )}
            {reply?.ok && reply.localModel === 'failed' && <p className="linkfit-warn">{localModelFailed(reply.localModelError)}</p>}
            {read.chart && !soldSizesMatch(read) && (
              <p className="linkfit-warn">Sizes sold didn&apos;t match the chart&apos;s labels, so every chart size is drawn.</p>
            )}
            {built && 'seed' in built && (
              <p className="linkfit-shape">
                <span>{shapeLabel(built.seed)}</span>
                {' · '}
                <span>{cutLabel(built.seed)}</span>
                {readBy && (
                  <>
                    {' · '}
                    <span>{readByLabel(readBy)}</span>
                  </>
                )}
              </p>
            )}
            {built && 'error' in built && <p className="linkfit-error">{built.error}</p>}
            {built && 'seed' in built && built.seed.sleeve === 'none' && <p className="linkfit-note">{NO_SLEEVELESS_PHOTO}</p>}
            {read.chart && <ChartTable read={read} />}
            {read.garmentSample && (
              <div className="linkfit-sample">
                <p className="linkfit-shape">{sampleLabel(read.brand, read.garmentSample.size)}</p>
                <ul>
                  {CHART_KEYS.filter((k) => read.garmentSample!.values[k]).map((k) => (
                    <li key={k} title={read.garmentSample!.values[k]!.source}>
                      {k} {read.garmentSample!.values[k]!.value} {read.garmentSample!.unit}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {reply?.ok && reply.skipped.length > 0 && (
              <details className="linkfit-dropped" open={!read.chart}>
                <summary>Tables not read as a size chart ({reply.skipped.length})</summary>
                <ul>
                  {reply.skipped.map((t, i) => (
                    <li key={i}>
                      {t.where === 'size-guide' ? 'size guide table' : 'page table'}: {t.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          <section className="linkfit-photos">
            <h2>Photo</h2>
            {read.colours.length > 0 && (
              <div className="linkfit-chips" role="group" aria-label="Colour">
                {read.colours.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    aria-pressed={c.name === colour}
                    onClick={() => {
                      setChose(true);
                      setColour(c.name);
                      setPhotoUrl(pickPhoto(read, c.name, marks));
                    }}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
            {!hasFlat && <p className="linkfit-warn">{NO_FLAT_PHOTO}</p>}
            {read.chart?.kind === 'body' && !photoPoints && <p className="linkfit-warn">{NO_PHOTO_LENGTH}</p>}
            <div className="linkfit-thumbs">
              <button
                type="button"
                aria-pressed={photoUrl === null}
                onClick={() => {
                  setChose(true);
                  setPhotoUrl(null);
                }}
              >
                No photo
              </button>
              {galleryFor(read, reply?.ok ? reply.photos : [], colour).map((u, i) => (
                <button
                  key={u}
                  type="button"
                  aria-label={`Photo ${i + 1}`}
                  aria-pressed={u === photoUrl}
                  title={photoTag(read, u, marks)}
                  onClick={() => {
                    setChose(true);
                    setPhotoUrl(u);
                  }}
                >
                  <img src={u} alt="" loading="lazy" referrerPolicy="no-referrer" />
                  {photoTag(read, u, marks) !== 'other' && <small>{photoTag(read, u, marks)}</small>}
                </button>
              ))}
            </div>
            {unconfirmed.length > 0 && (
              <div className="linkfit-unconfirmed">
                <p className="linkfit-meta">{COLOUR_UNCONFIRMED}</p>
                <div className="linkfit-thumbs">
                  {unconfirmed.map((u, i) => (
                    <button
                      key={u}
                      type="button"
                      aria-label={`Unconfirmed photo ${i + 1}`}
                      aria-pressed={u === photoUrl}
                      onClick={() => {
                        setChose(true);
                        setPhotoUrl(u);
                      }}
                    >
                      <img src={u} alt="" loading="lazy" referrerPolicy="no-referrer" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {photoUrl && !warpable && (
              <div className="linkfit-not-alone">
                <p className="linkfit-warn">{NOT_ALONE_PHOTO}</p>
                {/* Sleeveless tops stay drawn in colour: a photo's points assume sleeves. */}
                {read.sleeve !== 'none' && (
                  <button type="button" onClick={() => setFromModel(photoUrl)}>
                    {CUT_TOP_BUTTON}
                  </button>
                )}
                <button type="button" onClick={() => markAlone(photoUrl)}>
                  This is the shirt by itself
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFromModel(null);
                    setForced(photoUrl);
                  }}
                >
                  Warp it anyway
                </button>
              </div>
            )}
            {cutting && <p className="linkfit-status">{modelCut ? CUTTING_TOP : 'Cutting out the photo…'}</p>}
            {refusal && <p className="linkfit-warn">{refusal}</p>}
            {cut && !cut.ok && !refusal && <p className="linkfit-error">Cut-out failed: {cut.message}</p>}
            {filledPct !== null && <p className="linkfit-status">{filledLine(filledPct)}</p>}
            {cutOk && points && (
              <PointEditor
                src={cutOk.src}
                w={cutOk.w}
                h={cutOk.h}
                points={points}
                onChange={(p) => {
                  setPoints(p);
                  savePoints(cutOk.src, p);
                }}
                onReset={() => {
                  const guess = cutOk.landmarks ?? fallbackPoints(cutOk.w, cutOk.h);
                  setPoints(guess);
                  savePoints(cutOk.src, guess);
                }}
              />
            )}
          </section>

          <BodyControls body={body} onChange={setBody} />

          {built && 'garment' in built && (
            <section className="linkfit-stage">
              <h2>Every size</h2>
              <div className="linkfit-sizes">
                {built.garment.sizes.map((size) => {
                  const fit = fitGarment(model, built.garment, size.label);
                  return (
                    <figure key={size.label} aria-label={`Size ${size.label}`}>
                      <div className="linkfit-frame">
                        <Mannequin
                          body={model.measurements}
                          top={{ garment: built.garment, sizeLabel: size.label, fit }}
                          showFit
                          photos="all"
                          frame="body"
                          showHeightTape={false}
                        />
                      </div>
                      <figcaption>
                        <strong>{size.label}</strong> {summarize(fit, templateOf(built.garment)).headline}
                        <span className="linkfit-badge">{GRADE_BADGE[built.garment.grade]}</span>
                      </figcaption>
                    </figure>
                  );
                })}
                {photoUrl && (
                  <figure className="linkfit-original">
                    <img src={photoUrl} alt={`${read.brand}'s photo`} referrerPolicy="no-referrer" />
                    <figcaption>{photoCredit(read.brand)}</figcaption>
                  </figure>
                )}
              </div>
              {built.ratioRows.length > 0 && <RatioRows rows={built.ratioRows} />}
            </section>
          )}

          <AnswerKey url={readFor} colour={colour} onResult={setMismatches} />

          <LogRun
            read={read}
            url={readFor}
            shape={built && 'seed' in built ? (built.seed.source.tier === 'F' ? 'estimated' : 'real') : 'none'}
            photo={runPhoto}
            filledPct={filledPct}
            readBy={read.readBy ?? null}
            mismatches={mismatches}
            onLogged={() => void refreshRuns()}
          />
        </>
      )}

      <RunLog runs={runs} />
    </main>
  );
}

function ChartTable({ read }: { read: CheckedRead }) {
  const chart = read.chart!;
  const keys = CHART_KEYS.filter((k) => chart.rows.some((r) => r.values[k]));
  return (
    <>
      <p className="linkfit-meta">
        {chart.kind === 'garment' ? 'Garment chart' : 'Body chart'} · {chart.unit} · girth {chart.girth}
        {chart.girthInferred ? ` (worked out by code: ${chart.girthInferred})` : ''} · length from {chart.lengthFrom} · sleeve
        from {chart.sleeveFrom}
        {read.sizesSold ? ` · sold in ${read.sizesSold.join(', ')}` : ' · sizes sold not shown'}
      </p>
      <table className="linkfit-chart">
        <thead>
          <tr>
            <th>Size</th>
            {keys.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.rows.map((row) => (
            <tr key={row.size}>
              <th>{row.size}</th>
              {keys.map((k: ChartKey) => {
                const v = row.values[k];
                if (!v) return <td key={k}>–</td>;
                return (
                  <td key={k} title={v.source}>
                    <details>
                      <summary>
                        {v.value}
                        {v.range && <small> midpoint of {v.range[0]}–{v.range[1]}</small>}
                        {v.from === 'image' && <small> read from an image</small>}
                      </summary>
                      <q>{v.source}</q>
                    </details>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {read.dropped.length > 0 && (
        <details className="linkfit-dropped">
          <summary>Dropped ({read.dropped.length}): not used, never guessed</summary>
          <ul>
            {read.dropped.map((d, i) => (
              <li key={i}>
                {d.size} {d.key} “{d.raw}”: {droppedReasonLabel(d.reason)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function RatioRows({ rows }: { rows: { size: string; chartRatio: number; diff: number }[] }) {
  return (
    <div className="linkfit-ratios">
      <p>
        Photo vs chart (length ÷ flat chest):{' '}
        {rows.map((r) => `${r.size} ${r.diff >= 0 ? '+' : ''}${Math.round(r.diff * 100)}%`).join(' · ')}
      </p>
      {ratioWarning(rows) && <p className="linkfit-warn">{RATIO_WARNING}</p>}
    </div>
  );
}

function BodyControls({ body, onChange }: { body: BodyInput; onChange: (b: BodyInput) => void }) {
  const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
  const override = (key: 'chestCm' | 'waistCm' | 'hipsCm', v: string) => {
    const overrides = { ...body.overrides, [key]: num(v) };
    if (overrides[key] === undefined) delete overrides[key];
    onChange({ ...body, overrides });
  };
  return (
    <section className="linkfit-body">
      <h2>Body (stays on this page)</h2>
      <label>
        Height cm <input type="number" value={body.heightCm} onChange={(e) => onChange({ ...body, heightCm: Number(e.target.value) || body.heightCm })} />
      </label>
      <label>
        Weight kg <input type="number" value={body.weightKg} onChange={(e) => onChange({ ...body, weightKg: Number(e.target.value) || body.weightKg })} />
      </label>
      <label>
        Body type{' '}
        <select value={body.bodyType} onChange={(e) => onChange({ ...body, bodyType: e.target.value as BodyType })}>
          <option value="womens">women’s</option>
          <option value="mens">men’s</option>
        </select>
      </label>
      {(['chestCm', 'waistCm', 'hipsCm'] as const).map((k) => (
        <label key={k}>
          {k.replace('Cm', '')} cm <input type="number" placeholder="optional" value={body.overrides?.[k] ?? ''} onChange={(e) => override(k, e.target.value)} />
        </label>
      ))}
    </section>
  );
}

interface LogRunProps {
  read: CheckedRead;
  url: string;
  shape: 'real' | 'estimated' | 'none';
  photo: RunEntry['photo'];
  filledPct: number | null;
  readBy: ReadBy | null;
  mismatches: number | null;
  onLogged: () => void;
}

function LogRun({ read, url, shape, photo, filledPct, readBy, mismatches, onLogged }: LogRunProps) {
  const [result, setResult] = useState<RunResult>('looked right');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  return (
    <section className="linkfit-log">
      <h2>Log this run</h2>
      <select aria-label="Result" value={result} onChange={(e) => setResult(e.target.value as RunResult)}>
        {RUN_RESULTS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <input aria-label="Note" placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
      <button
        type="button"
        onClick={() => {
          setStatus('Saving…');
          api
            .logRun({
              at: new Date().toISOString(),
              url,
              brand: read.brand,
              found: read.found,
              shape,
              photo,
              blocked: false,
              result,
              note,
              answerKeyMismatches: mismatches,
              readBy,
              filledPct,
            })
            .then((r) => {
              setStatus(r.ok ? 'Logged.' : 'Not logged.');
              onLogged();
            })
            .catch(() => setStatus('Not logged.'));
        }}
      >
        Log this run
      </button>
      {status && <span className="linkfit-status"> {status}</span>}
    </section>
  );
}

type AnswerState = { rows: SizeMismatch[] } | { message: string } | null;

/**
 * Uniqlo US and Zara US links: Choudo's own reader is the answer key for the generic
 * code reader (the page's tables and JSON-LD, no brand reader), so Ryo sees how well
 * it would read a brand that has no reader of its own.
 */
function AnswerKey({ url, colour, onResult }: { url: string; colour: string | null; onResult: (n: number | null) => void }) {
  const link = parseProductLink(url);
  const [state, setState] = useState<AnswerState>(null);
  const [busy, setBusy] = useState(false);
  if (!link || link.brand === 'unknown') return null;
  const brand = link.brand === 'uniqlo' ? 'Uniqlo' : 'Zara';
  const versus = `Code reader vs Choudo's ${brand} reader`;
  const check = () => {
    setBusy(true);
    api
      .answerKey(url)
      .then((r): AnswerState => {
        if (!r.ok) return { message: r.message };
        if (!r.garment) return { message: `No answer key for this ${brand} link.` };
        if (!r.codeRead?.chart) {
          const why = r.skipped.map((t) => `${t.where === 'size-guide' ? 'size guide table' : 'page table'}: ${t.reason}`).join('; ');
          return { message: `The code reader found no size chart${why ? ` (${why})` : ''}.` };
        }
        // The chart against the chart: every row, even a size out of stock today (Zara's S).
        const seed = garmentSeed({ ...r.codeRead, isTop: true, sizesSold: null }, { url, capturedOn: today(), colourName: colour });
        if ('error' in seed) return { message: `The code reader's chart: ${seed.error}` };
        const rows = compareSizes(seed, r.garment);
        onResult(rows.length);
        return { rows };
      })
      .catch((e: unknown): AnswerState => ({ message: String(e) }))
      .then((next) => setState(next))
      .finally(() => setBusy(false));
  };
  return (
    <section className="linkfit-answer">
      <h2>Answer key</h2>
      <button type="button" disabled={busy} onClick={check}>
        Check against Choudo&apos;s reader
      </button>
      {busy && <p className="linkfit-status">Opening the page for the code reader… (up to a minute)</p>}
      {state && 'message' in state && <p className="linkfit-error">{state.message}</p>}
      {state && 'rows' in state && state.rows.length === 0 && <p className="linkfit-shape">{versus}: matches</p>}
      {state && 'rows' in state && state.rows.length > 0 && (
        <table className="linkfit-chart">
          <caption>{versus} (cm, girths flat): code vs Choudo</caption>
          <tbody>
            {state.rows.map((r, i) => (
              <tr key={i}>
                <th>{r.size}</th>
                <td>{r.key}</td>
                <td>{Number.isNaN(r.a) ? 'missing' : r.a.toFixed(1)}</td>
                <td>{Number.isNaN(r.b) ? 'missing' : r.b.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function RunLog({ runs }: { runs: RunEntry[] }) {
  if (!runs.length) return null;
  return (
    <section className="linkfit-runs">
      <h2>Run log ({runs.length}) · app/photo-sources/link-fit/runs.jsonl</h2>
      <table className="linkfit-chart">
        <thead>
          <tr>
            <th>When</th>
            <th>Shop</th>
            <th>Found</th>
            <th>Shape</th>
            <th>Photo</th>
            <th>Result</th>
            <th>Answer key</th>
            <th>Read by</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {[...runs].reverse().map((r, i) => (
            <tr key={i}>
              <td>{r.at.slice(0, 16).replace('T', ' ')}</td>
              <td>{r.brand}</td>
              <td>{r.found}</td>
              <td>{r.shape}</td>
              <td>{r.photo === 'from-model' && typeof r.filledPct === 'number' ? `${r.photo}, ${Math.round(r.filledPct)}% filled` : r.photo}</td>
              <td>{r.result}</td>
              <td>{r.answerKeyMismatches === null ? '–' : r.answerKeyMismatches === 0 ? 'matches' : `${r.answerKeyMismatches} off`}</td>
              <td>{r.readBy ?? '–'}</td>
              <td>{r.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
