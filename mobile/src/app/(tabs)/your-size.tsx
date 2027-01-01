import type { BrandKey, PieceKind } from '@choudo/core/domain/links';
import { shopBody, type BodyRecord } from '@choudo/core/domain/sizes';
import { openingStage, starterShops, toggleShop } from '@choudo/core/ui-logic/screens/myShops';
import { FIRST_VIEW, hasSizes } from '@choudo/core/ui-logic/screens/yourSize';
import type { UnitSystem } from '@choudo/core/ui-logic/state/stored';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';

import { useBodyExtras } from '@/hooks/use-body-extras';
import { useMyShops } from '@/hooks/use-my-shops';
import { useRecord } from '@/hooks/use-record';
import { useStarted } from '@/hooks/use-started';
import { useUnits } from '@/hooks/use-units';
import { Shops } from '@/screens/shops';
import { YourSize, type YourSizeHandle } from '@/screens/your-size';
import { FirstSize } from '@/screens/your-size/first-size';
import { MensForm } from '@/screens/your-size/mens-form';

/** The Your size tab, where a first visit opens: her two questions, then her sizes, or the men's form once that's saved. */
export default function YourSizeRoute() {
  const [record, setRecord] = useRecord();
  const [units, setUnits] = useUnits();
  const extras = useBodyExtras();
  const [firstVisit] = useState(!useStarted());
  if (record.bodyType === 'mens') {
    return <MensForm saved record={record} units={units} onSave={setRecord} onUnitsChange={setUnits} onWomens={setRecord} extras={extras} />;
  }
  return <HerSizes record={record} onChange={setRecord} units={units} onUnitsChange={setUnits} onAbout={firstVisit ? undefined : extras.onAbout} />;
}

interface HerSizesProps {
  record: BodyRecord;
  onChange: (record: BodyRecord) => void;
  units: UnitSystem;
  onUnitsChange: (units: UnitSystem) => void;
  onAbout?: () => void;
}

/** Where she shops, then what she wears at one of those shops, then her sizes: one page, so the tab bar can join it. */
function HerSizes({ record, onChange, units, onUnitsChange, onAbout }: HerSizesProps) {
  const [shops, saveShops] = useMyShops();
  const barShows = useStarted();
  const [kind, setKind] = useState<PieceKind>(FIRST_VIEW.kind);
  // Once she has seen her sizes, taking the last one away doesn't send her back to a question.
  const sized = hasSizes(record);
  const [seen, setSeen] = useState(sized);
  if (sized && !seen) setSeen(true);
  const stage = seen && shops !== null ? 'rail' : openingStage(record, shops);

  // The tags drop when a question gives way to them, once she's here to see it: the height page can be over this one.
  const here = useIsFocused();
  const [asking, setAsking] = useState(stage !== 'rail');
  const [drop, setDrop] = useState(0);
  if (asking && stage === 'rail' && here) {
    setAsking(false);
    setDrop(drop + 1);
  }

  /** With no shop of hers, she starts with a few that sell her size. */
  function startWith(picked: readonly BrandKey[], from: BodyRecord) {
    if (picked.length === 0) saveShops(starterShops(shopBody(from)));
  }
  // Sizes can also come from the height page, over the size question.
  const last = useRef(stage);
  useEffect(() => {
    if (last.current === 'size' && stage === 'rail') startWith(shops!, record);
    last.current = stage;
  }, [stage]);

  // It stays there under the other tabs and screens, so leaving it is what counts a number still being typed, and quiets the drop.
  const page = useRef<YourSizeHandle>(null);
  useFocusEffect(
    useCallback(
      () => () => {
        page.current?.leave();
        Keyboard.dismiss();
      },
      [],
    ),
  );

  const openHeight = () => router.push('/height');
  switch (stage) {
    case 'shops':
      return (
        <WhereSheShops
          overTabs={barShows}
          onPicked={(picked) => {
            saveShops(picked);
            if (sized) startWith(picked, record);
          }}
        />
      );
    case 'size':
      return (
        <FirstSize
          record={record}
          shops={shops!}
          units={units}
          onUnitsChange={onUnitsChange}
          onDone={(next) => {
            onChange(next);
            startWith(shops!, next);
          }}
          onHeight={openHeight}
          overTabs={barShows}
        />
      );
    case 'rail':
      return (
        <YourSize
          ref={page}
          record={record}
          units={units}
          onChange={onChange}
          onUnitsChange={onUnitsChange}
          lastKind={kind}
          onKind={setKind}
          shops={shops!}
          drop={drop}
          onShop={(shop, forKind) => router.push(`/shop/${shop}?kind=${forKind}`)}
          onAddShop={() => router.push(`/shops?kind=${kind}`)}
          onHeight={openHeight}
          onAbout={onAbout}
        />
      );
  }
}

/** The first question. Her picks are saved on Continue; closed before that, it's asked again. */
function WhereSheShops({ overTabs, onPicked }: { overTabs: boolean; onPicked: (shops: BrandKey[]) => void }) {
  const [picked, setPicked] = useState<BrandKey[]>([]);
  const count = picked.length;
  return (
    <Shops
      title="Where do you shop?"
      lead="Pick a couple you buy from most."
      shops={picked}
      body={null}
      kind="top"
      onToggle={(shop) => setPicked(toggleShop(picked, shop))}
      action={{
        title: count === 0 ? 'Pick at least one' : `Continue with ${count} ${count === 1 ? 'shop' : 'shops'}`,
        disabled: count === 0,
        onPress: () => onPicked(picked),
      }}
      skip={{ title: 'I don’t shop at any of these', onPress: () => onPicked([]) }}
      overTabs={overTabs}
    />
  );
}
