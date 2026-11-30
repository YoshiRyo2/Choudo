import { describe, expect, it } from 'vitest';
import { safeFilePath } from './filePath';

const ROOT = '/app/photo-sources/link-fit';

describe('safeFilePath', () => {
  it('accepts a file inside one link folder', () => {
    expect(safeFilePath(ROOT, '0123456789abcdef/cutout.png')).toBe('/app/photo-sources/link-fit/0123456789abcdef/cutout.png');
  });

  it('refuses a way out of the cache', () => {
    expect(safeFilePath(ROOT, '../../.env.local')).toBeNull();
    expect(safeFilePath(ROOT, '0123456789abcdef/../../../.env.local')).toBeNull();
    expect(safeFilePath(ROOT, '%2e%2e/%2e%2e/.env.local')).toBeNull();
    expect(safeFilePath(ROOT, '..\\..\\.env.local')).toBeNull();
  });

  it('refuses absolute paths and the browser profile', () => {
    expect(safeFilePath(ROOT, '/etc/passwd')).toBeNull();
    expect(safeFilePath(ROOT, '.profile/Default/Cookies')).toBeNull();
    expect(safeFilePath(ROOT, '')).toBeNull();
  });
});
