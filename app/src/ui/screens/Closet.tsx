import { useMemo, useState } from 'react';
import type { BodyModel } from '@choudo/core/domain/body';
import type { PreferenceSpec } from '@choudo/core/domain/fit';
import type { Garment } from '@choudo/core/domain/garments';
import type { BrandProduct } from '@choudo/core/domain/links';
import { modelNeeds, type BodyRecord, type ShopBody } from '@choudo/core/domain/sizes';
import { AboutSheet } from '../components/AboutSheet';
import { AskHeight } from '../components/AskHeight';
import { SegmentedControl } from '../components/SegmentedControl';
import { resolveOutfit } from '@choudo/core/ui-logic/state/outfit';
import { foldersContaining } from '@choudo/core/ui-logic/state/closet';
import type { FolderItem, Outfit, UnitSystem } from '@choudo/core/ui-logic/state/stored';
import type { Closet as ClosetState } from '../state/useCloset';
import { FolderPicker } from './closet/FolderPicker';
import { FoldersTab } from './closet/FoldersTab';
import { LikedTab } from './closet/LikedTab';
import { OutfitsTab } from './closet/OutfitsTab';
import './Closet.css';

export type ClosetTab = 'liked' | 'folders' | 'outfits';

/** The item whose folders are being edited, and what to call it. */
interface Filing {
  item: FolderItem;
  title: string;
}

interface ClosetProps {
  section: ClosetTab;
  onSectionChange: (section: ClosetTab) => void;
  /** What the garments are fitted to; null until there's a height, asked for in each section that needs one. */
  model: BodyModel | null;
  record: BodyRecord;
  onRecordChange: (record: BodyRecord) => void;
  units: UnitSystem;
  /** What a brand's chart goes by. */
  shop: ShopBody;
  preference: PreferenceSpec;
  /** Every garment the app may show (`publicGarments`): likes, folders and outfits that point elsewhere are skipped. */
  garments: readonly Garment[];
  /** Brands' own products that may be shown, saved ones that are no longer listed too: liked ones are in the Liked tab only. */
  brandProducts: readonly BrandProduct[];
  closet: ClosetState;
  /** The fitting room's outfit, as stored. */
  outfit: Outfit;
  onOpenItem: (item: Garment | BrandProduct) => void;
  onWear: (outfit: Outfit) => void;
  onOpenDiscover: () => void;
}

/** Liked garments, folders of them, and saved outfits. */
export function Closet({
  section: tab,
  onSectionChange: setTab,
  model,
  record,
  onRecordChange,
  units,
  shop,
  preference,
  garments,
  brandProducts,
  closet,
  outfit,
  onOpenItem,
  onWear,
  onOpenDiscover,
}: ClosetProps) {
  const current = useMemo(() => model && resolveOutfit(outfit, model, preference, garments, garments), [outfit, model, preference, garments]);
  const [filing, setFiling] = useState<Filing | null>(null);
  const [about, setAbout] = useState(false);
  const folderCount = (kind: FolderItem['kind']) => (id: string) =>
    foldersContaining(closet.folders, { kind, id }).length;
  const askHeight = <AskHeight needs={modelNeeds(record)} record={record} units={units} onChange={onRecordChange} />;

  return (
    <main className="closet">
      <header className="screen-head">
        <h1>Saved</h1>
        <button type="button" className="button button--quiet screen-head__action" onClick={() => setAbout(true)}>
          About
        </button>
      </header>
      {about && <AboutSheet onClose={() => setAbout(false)} />}
      <div className="closet__tabs">
        <SegmentedControl
          label="Saved section"
          hideLabel
          value={tab}
          options={[
            { value: 'liked', label: 'Liked' },
            { value: 'folders', label: 'Folders' },
            { value: 'outfits', label: 'Outfits' },
          ]}
          onChange={setTab}
        />
      </div>

      {tab === 'liked' && (
        <LikedTab
          askHeight={askHeight}
          model={model}
          shop={shop}
          preference={preference}
          garments={garments}
          brandProducts={brandProducts}
          likedIds={closet.liked}
          onOpen={onOpenItem}
          onUnlike={closet.unlike}
          folderCount={folderCount('garment')}
          onFolders={(g) => setFiling({ item: { kind: 'garment', id: g.id }, title: g.name })}
          onOpenDiscover={onOpenDiscover}
        />
      )}
      {tab === 'outfits' && (
        <OutfitsTab
          askHeight={askHeight}
          model={model}
          garments={garments}
          outfits={closet.outfits}
          current={current}
          onSave={closet.saveOutfit}
          onWear={onWear}
          onDelete={closet.deleteOutfit}
          folderCount={folderCount('outfit')}
          onFolders={(o) => setFiling({ item: { kind: 'outfit', id: o.id }, title: o.name })}
        />
      )}
      {tab === 'folders' && (
        <FoldersTab
          askHeight={askHeight}
          model={model}
          garments={garments}
          folders={closet.folders}
          outfits={closet.outfits}
          onCreate={closet.createFolder}
          onRename={closet.renameFolder}
          onDelete={closet.deleteFolder}
          onRemove={closet.removeFromFolder}
          onOpenGarment={onOpenItem}
          onWear={onWear}
        />
      )}

      {filing && (
        <FolderPicker
          title={filing.title}
          item={filing.item}
          folders={closet.folders}
          onToggle={(folderId) => closet.toggleInFolder(folderId, filing.item)}
          onCreate={(name) => closet.createFolderWith(name, filing.item)}
          onClose={() => setFiling(null)}
        />
      )}
    </main>
  );
}
