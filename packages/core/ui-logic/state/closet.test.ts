import { describe, expect, it } from 'vitest';
import {
  addToFolder,
  cleanName,
  createFolder,
  deleteFolder,
  deleteOutfit,
  folderSummary,
  foldersContaining,
  isHiddenGarment,
  shownFolderItems,
  shownLikes,
  showsOutfit,
  nextOutfitName,
  outfitOf,
  removeEverywhere,
  removeFromFolder,
  renameFolder,
  saveOutfit,
  toggleInFolder,
} from './closet';
import { GARMENTS, publicGarments } from '../../domain/garments';
import { EMPTY_OUTFIT, type Folder, type SavedOutfit } from './stored';

const tee = { kind: 'garment', id: 'tee' } as const;
const jeans = { kind: 'garment', id: 'jeans' } as const;
const look = { kind: 'outfit', id: 'tee' } as const; // same id, different kind

const twoFolders = (): Folder[] => createFolder(createFolder([], 'f1', 'Work'), 'f2', 'Weekend');

describe('cleanName', () => {
  it('trims, squashes spaces and rejects blanks', () => {
    expect(cleanName('  Date   night ')).toBe('Date night');
    expect(cleanName('   ')).toBeNull();
    expect(cleanName('x'.repeat(60))).toHaveLength(40);
  });
});

describe('folders', () => {
  it('creates, renames and deletes', () => {
    const folders = twoFolders();
    expect(folders.map((f) => f.name)).toEqual(['Work', 'Weekend']);
    expect(renameFolder(folders, 'f1', ' Office ').map((f) => f.name)).toEqual(['Office', 'Weekend']);
    expect(deleteFolder(folders, 'f1').map((f) => f.id)).toEqual(['f2']);
  });

  it('ignores blank names', () => {
    const folders = twoFolders();
    expect(createFolder(folders, 'f3', '  ')).toBe(folders);
    expect(renameFolder(folders, 'f1', '')).toBe(folders);
  });

  it('adds items newest first, never twice', () => {
    let folders = addToFolder(twoFolders(), 'f1', tee);
    folders = addToFolder(folders, 'f1', jeans);
    folders = addToFolder(folders, 'f1', tee);
    expect(folders[0]!.items).toEqual([jeans, tee]);
  });

  it('tells garments and outfits apart even with the same id', () => {
    const folders = addToFolder(addToFolder(twoFolders(), 'f1', tee), 'f1', look);
    expect(folders[0]!.items).toEqual([look, tee]);
    expect(removeFromFolder(folders, 'f1', tee)[0]!.items).toEqual([look]);
  });

  it('lets one item sit in several folders', () => {
    const folders = addToFolder(addToFolder(twoFolders(), 'f1', tee), 'f2', tee);
    expect(foldersContaining(folders, tee).map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(foldersContaining(removeEverywhere(folders, tee), tee)).toEqual([]);
  });

  it('toggles membership', () => {
    const on = toggleInFolder(twoFolders(), 'f2', tee);
    expect(on[1]!.items).toEqual([tee]);
    expect(toggleInFolder(on, 'f2', tee)[1]!.items).toEqual([]);
    expect(toggleInFolder(on, 'missing', tee)).toBe(on);
  });
});

describe('folderSummary', () => {
  it('counts garments and outfits', () => {
    const [work] = twoFolders();
    expect(folderSummary(work!)).toBe('Empty');
    expect(folderSummary({ ...work!, items: [tee] })).toBe('1 garment');
    expect(folderSummary({ ...work!, items: [tee, jeans, look] })).toBe('2 garments, 1 outfit');
  });
});

describe('outfits', () => {
  const current = { topId: 'tee', topSize: 'M', bottomId: 'jeans', bottomSize: '32x32', outerId: null, outerSize: null, onepieceId: null, onepieceSize: null };

  it('saves the current outfit at the front with its sizes', () => {
    const outfits = saveOutfit([], current, 'o1', 'Friday', '2026-11-18T10:00:00Z');
    const more = saveOutfit(outfits, { ...current, topSize: 'L' }, 'o2', 'Saturday', '2026-11-18T11:00:00Z');
    expect(more.map((o) => o.name)).toEqual(['Saturday', 'Friday']);
    expect(outfitOf(more[1]!)).toEqual(current);
  });

  it('names blank outfits "Outfit N", skipping names in use', () => {
    const named = (...names: string[]) => names.map((name, i) => ({ ...current, id: `${i}`, name, savedAt: '' }) as SavedOutfit);
    expect(nextOutfitName([])).toBe('Outfit 1');
    expect(nextOutfitName(named('Outfit 1', 'Outfit 3'))).toBe('Outfit 2');
    expect(nextOutfitName(named('Outfit 1', 'Outfit 2'))).toBe('Outfit 3');
    expect(saveOutfit(named('Outfit 1'), current, 'o9', '  ', '')[0]!.name).toBe('Outfit 2');
  });

  it('deletes by id', () => {
    const outfits = saveOutfit(saveOutfit([], current, 'o1', 'A', ''), current, 'o2', 'B', '');
    expect(deleteOutfit(outfits, 'o1').map((o) => o.id)).toEqual(['o2']);
  });
});

describe('outfits with a jacket', () => {
  it('saves and loads the jacket and its size', () => {
    const withJacket = { topId: 'tee', topSize: 'M', bottomId: null, bottomSize: null, outerId: 'port-authority-j317', outerSize: 'L', onepieceId: null, onepieceSize: null };
    const saved = saveOutfit([], withJacket, 'o1', 'Cold day', '')[0]!;
    expect(saved.outerId).toBe('port-authority-j317');
    expect(outfitOf(saved)).toEqual(withJacket);
  });
});

describe('what the public catalogue hides', () => {
  const live = publicGarments(GARMENTS, { includeSamples: false });
  const dev = publicGarments(GARMENTS, { includeSamples: true });
  const sampleOutfit: SavedOutfit = {
    ...EMPTY_OUTFIT,
    id: 'o-sample',
    name: 'Chinos day',
    savedAt: '2026-11-01T00:00:00.000Z',
    topId: 'gildan-5000',
    topSize: 'L',
    bottomId: 'fieldline-slim-chino',
    bottomSize: '32',
  };
  const realOutfit: SavedOutfit = { ...sampleOutfit, id: 'o-real', name: 'Tee', bottomId: null, bottomSize: null };

  it('calls a sample hidden on the public site, but never a garment that is gone', () => {
    expect(isHiddenGarment('fieldline-slim-chino', live)).toBe(true);
    expect(isHiddenGarment('fieldline-slim-chino', dev)).toBe(false);
    expect(isHiddenGarment('gildan-5000', live)).toBe(false);
    expect(isHiddenGarment('no-such-garment', live)).toBe(false);
  });

  it('skips a saved outfit with a Fieldline item, and shows it again where samples show', () => {
    expect(showsOutfit(sampleOutfit, live)).toBe(false);
    expect(showsOutfit(realOutfit, live)).toBe(true);
    expect(showsOutfit(sampleOutfit, dev)).toBe(true);
  });

  it('skips liked samples and gone ids, keeping the stored order', () => {
    const likes = ['fieldline-oxford', 'gildan-18500', 'gone', 'gildan-5000'];
    expect(shownLikes(likes, live).map((g) => g.id)).toEqual(['gildan-18500', 'gildan-5000']);
    expect(shownLikes(likes, dev).map((g) => g.id)).toEqual(['fieldline-oxford', 'gildan-18500', 'gildan-5000']);
  });

  it('skips hidden garments and outfits that wear one in a folder, without changing the folder', () => {
    const folder: Folder = {
      id: 'f',
      name: 'Mixed',
      items: [
        { kind: 'garment', id: 'corvo-slim-jean' },
        { kind: 'garment', id: 'gildan-5000' },
        { kind: 'outfit', id: 'o-sample' },
        { kind: 'outfit', id: 'o-real' },
      ],
    };
    const items = shownFolderItems(folder, [sampleOutfit, realOutfit], live);
    expect(items).toEqual([
      { kind: 'garment', id: 'gildan-5000' },
      { kind: 'outfit', id: 'o-real' },
    ]);
    expect(folder.items).toHaveLength(4);
    expect(shownFolderItems(folder, [sampleOutfit, realOutfit], dev)).toHaveLength(4);
  });
});

describe('liked brand products', () => {
  it('are shown among the garments in liked order; one gone from the generated file is skipped', () => {
    const available = [{ id: 'tee' }, { id: 'edikted:1' }];
    expect(shownLikes(['edikted:gone', 'edikted:1', 'tee'], available)).toEqual([{ id: 'edikted:1' }, { id: 'tee' }]);
  });
});
