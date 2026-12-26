import { useEffect, useRef, useState } from 'react';
import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { SHOP_ORDER, shopBody, type BodyRecord, type ShopBody, type WornFit } from '@choudo/core/domain/sizes';
import {
  canSize,
  hasSizes,
  headline,
  measured,
  openingView,
  shopRow,
  tapFit,
  tapKind,
  tapShop,
  tapSize,
  type YourSizeView,
} from '@choudo/core/ui-logic/screens/yourSize';
import { sizeTrust } from '@choudo/core/ui-logic/sizeTrust';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { track } from '../analytics';
import { UnitSwitch } from './yourSize/BodyFields';
import { GirthFields } from './yourSize/GirthFields';
import { ShopRow } from './yourSize/ShopRow';
import { useGirths, type GirthKey } from './yourSize/useGirths';
import './YourSize.css';

interface YourSizeProps {
  record: BodyRecord;
  units: UnitSystem;
  onChange: (record: BodyRecord) => void;
  onUnitsChange: (units: UnitSystem) => void;
  /** The kind of clothes on show when the page was last open. */
  lastKind: PieceKind;
  onKind: (kind: PieceKind) => void;
  /** Opens the height and weight page. */
  onHeight: () => void;
  /** Absent on the first visit. */
  onAbout?: () => void;
}

const KINDS: readonly PieceKind[] = ['top', 'bottoms', 'dress'];
const KIND_LABEL: Record<PieceKind, string> = { top: 'Tops', bottoms: 'Bottoms', dress: 'Dresses' };

/** The record with one measurement typed (cm), or emptied. */
function withGirth(record: BodyRecord, key: GirthKey, cm: number | undefined): BodyRecord {
  const { overrides, ...rest } = record;
  const { [key]: _, ...others } = overrides ?? {};
  const next = cm === undefined ? others : { ...others, [key]: cm };
  return Object.keys(next).length > 0 ? { ...rest, overrides: next } : rest;
}

/** What a screen reader hears after a change: every shop's size at once, or what the kind on show still needs. */
function announcement(view: YourSizeView, body: ShopBody, units: UnitSystem): string {
  const can = canSize(body);
  if (!can[view.kind]) return can.top || can.bottoms ? headline(view, body) : '';
  if (view.open) return '';
  const sizes = SHOP_ORDER.map((shop) => {
    const { name, size, stops } = shopRow(shop, view, body, units);
    return `${name} ${size ?? stops!.replace('Stops', 'stops')}`;
  });
  return `${KIND_LABEL[view.kind]}: ${sizes.join(', ')}.`;
}

/** Your size: her bust, waist and hips, and her size at every shop. Either fills in the other. Women's clothes only. */
export function YourSize({ record, units, onChange, onUnitsChange, lastKind, onKind, onHeight, onAbout }: YourSizeProps) {
  const body = shopBody(record);
  const [view, setView] = useState(() => openingView(body, lastKind));
  const [said, setSaid] = useState('');
  const page = useRef<HTMLElement>(null);
  // One tap can both save a typed number (`saveWaiting`) and pick a size: each must see the other's change.
  const now = useRef({ record, view });
  now.current = { record, view };

  const shown = hasSizes(record);
  useEffect(() => {
    if (shown) track('sizes-shown');
  }, [shown]);
  useEffect(() => onKind(view.kind), [onKind, view.kind]);

  function look(next: YourSizeView, say: string) {
    now.current.view = next;
    setView(next);
    setSaid(say);
  }
  function save(next: { record: BodyRecord; view: YourSizeView }) {
    now.current.record = next.record;
    onChange(next.record);
    look(next.view, announcement(next.view, shopBody(next.record), units));
  }

  function saveGirth(key: GirthKey, cm: number | undefined) {
    const before = now.current.record;
    if (before.overrides?.[key] === cm) return;
    const after = withGirth(before, key, cm);
    if (cm !== undefined) track('measurement-typed');
    save({ record: after, view: measured(now.current.view, shopBody(before), shopBody(after)) });
  }
  const girths = useGirths({ record, units, onSave: saveGirth, onUnitsChange, page });

  // In the tap's own handler: a listener on the page would let React redraw, and the button go, before its click.
  function pickKind(kind: PieceKind) {
    girths.saveWaiting();
    const known = shopBody(now.current.record);
    const next = tapKind(now.current.view, kind, known);
    look(next, announcement(next, known, units));
  }
  /** Opens a shop, or closes the open one: what she saw when she tapped, as a number saved by the tap may have closed it. */
  function pickShop(shop: BrandKey) {
    girths.saveWaiting();
    const { view: next, record: known } = now.current;
    if ((next.open === shop) === (view.open === shop)) look(tapShop(next, shop, shopBody(known)), '');
  }

  /** The height page starts from the record as it is then. */
  function openHeight() {
    girths.saveWaiting();
    onHeight();
  }

  const kindKnown = canSize(body)[view.kind];
  const starting = !shown && !view.open;
  const answered = kindKnown && !view.open;
  const trust = answered ? sizeTrust(view.kind, body, 'page') : null;

  return (
    <main ref={page} className="your-size">
      <p className="wordmark your-size__wordmark">choudo</p>
      <h1 className="your-size__headline">{headline(view, body)}</h1>

      <GirthFields state={girths} body={body} />

      <div className="your-size__lead">
        {starting ? (
          <p>Or tap a shop you already buy from.</p>
        ) : (
          <div role="group" aria-label="Kind of clothes" className="your-size__kinds">
            {KINDS.map((kind) => (
              <button key={kind} type="button" className="your-size__choice" aria-pressed={kind === view.kind} onClick={() => pickKind(kind)}>
                <span>{KIND_LABEL[kind]}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="your-size__shops">
        {SHOP_ORDER.map((shop) => (
          <ShopRow
            key={shop}
            row={shopRow(shop, view, body, units)}
            kind={view.kind}
            onToggle={() => pickShop(shop)}
            // For the size she was asked, which is the one on show: a number saved by the tap may change the kind.
            onSize={(size, picked) => {
              girths.saveWaiting();
              if (!picked) track('worn-size-added');
              save(tapSize(now.current.record, view, shop, size));
            }}
            onFit={(fit: WornFit) => {
              girths.saveWaiting();
              save(tapFit(now.current.record, view, shop, fit));
            }}
          />
        ))}
      </div>

      {starting && (
        <div className="your-size__foot">
          <button type="button" className="your-size__link" onClick={openHeight}>
            Use height and weight
          </button>
          <span className="your-size__private">Stays on this device.</span>
        </div>
      )}
      {trust && (
        <>
          <p className="your-size__trust">
            <strong>{trust.lead}</strong>
            {trust.rest}
          </p>
          <div className="your-size__foot">
            <button type="button" className="your-size__link" onClick={openHeight}>
              Add height, weight or bra size
            </button>
            <UnitSwitch units={units} onChange={girths.switchTo} />
          </div>
          {onAbout && (
            <button type="button" className="your-size__link" onClick={onAbout}>
              About Choudo
            </button>
          )}
        </>
      )}

      <p role="status" className="visually-hidden">
        {said}
      </p>
    </main>
  );
}
