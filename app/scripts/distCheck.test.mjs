import { describe, expect, it } from 'vitest';
import { DEV_ONLY_TEXT, distProblems } from './distCheck.mjs';

const base = '/Choudo/';
const indexHtml = `<!doctype html><html><head>
<link rel="icon" href="/Choudo/favicon.ico" />
<link rel="manifest" href="/Choudo/manifest.webmanifest" />
<script type="module" crossorigin src="/Choudo/assets/index-abc.js"></script>
<script data-goatcounter="https://choudo.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>
</head><body></body></html>`;
const manifest = { start_url: './', icons: [{ src: 'icon-192.png' }, { src: 'icon-512.png' }] };
const files = [
  'index.html',
  'favicon.ico',
  'manifest.webmanifest',
  'assets/index-abc.js',
  'icon-192.png',
  'icon-512.png',
  'sw.js',
  'garments/ryo-grey-polo-front.png',
  'privacy.html',
  'support.html',
];
const localOnly = ['garments/gildan-5000-front.png', 'garments/ryo-navy-graphic-tee-front.png'];
const swSource = 'const BUILD = {"cache":"choudo-1a2b3c","precache":["./","assets/index-abc.js"]};';
const analytics = {
  script: 'https://gc.zgo.at/count.js',
  tag: '<script data-goatcounter="https://choudo.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>',
};
const page = (title) => `<!doctype html><html><head><title>${title}</title></head><body><a href="./">Open Choudo</a></body></html>`;
const pages = { 'privacy.html': page('Privacy policy'), 'support.html': page('Support') };
const clean = { files, indexHtml, manifest, localOnly, base, swSource, analytics, pages };

describe('distProblems', () => {
  it('passes a clean build', () => {
    expect(distProblems(clean)).toEqual([]);
  });

  it('flags a root-relative URL outside the base path', () => {
    const html = indexHtml.replace('/Choudo/favicon.ico', '/favicon.ico');
    expect(distProblems({ ...clean, indexHtml: html })).toEqual(['index.html: /favicon.ico is outside /Choudo/']);
  });

  it('checks a site served at the root: its own files pass, another site’s script fails', () => {
    const atRoot = { ...clean, base: '/', indexHtml: indexHtml.replaceAll('/Choudo/', '/') };
    expect(atRoot.indexHtml).toContain('src="/assets/index-abc.js"');
    expect(distProblems(atRoot)).toEqual([]);
    const elsewhere = atRoot.indexHtml.replace('</head>', '<script src="https://cdn.example/x.js"></script>\n</head>');
    expect(distProblems({ ...atRoot, indexHtml: elsewhere })).toEqual([
      'index.html: https://cdn.example/x.js is on another site (only https://gc.zgo.at/count.js may be)',
    ]);
  });

  it('flags an index.html URL with no file behind it', () => {
    const html = indexHtml.replace('index-abc.js', 'index-old.js');
    expect(distProblems({ ...clean, indexHtml: html })).toEqual([
      'index.html: /Choudo/assets/index-old.js is not in dist/',
      'sw.js does not precache assets/index-old.js',
    ]);
  });

  it('allows only GoatCounter’s script from another site and nothing else', () => {
    const html = indexHtml.replace('</head>', '<link rel="stylesheet" href="https://fonts.example.com/x.css" />\n<script src="//cdn.example.com/a.js"></script>\n</head>');
    expect(distProblems({ ...clean, indexHtml: html })).toEqual([
      'index.html: https://fonts.example.com/x.css is on another site (only https://gc.zgo.at/count.js may be)',
      'index.html: //cdn.example.com/a.js is on another site (only https://gc.zgo.at/count.js may be)',
    ]);
  });

  it('flags a production build without the GoatCounter script, or with it twice', () => {
    const without = indexHtml.replace(analytics.tag, '');
    expect(distProblems({ ...clean, indexHtml: without })).toEqual([
      'index.html has the GoatCounter script 0 times, not once (build/goatCounter.ts)',
    ]);
    const twice = indexHtml.replace(analytics.tag, analytics.tag + analytics.tag);
    expect(distProblems({ ...clean, indexHtml: twice })).toEqual([
      'index.html has the GoatCounter script 2 times, not once (build/goatCounter.ts)',
    ]);
  });

  it('flags a manifest icon or start_url with no file behind it', () => {
    const broken = { start_url: './', icons: [{ src: '/icon-192.png' }, { src: 'icon-512.png' }] };
    expect(distProblems({ ...clean, manifest: broken })).toEqual(['manifest: icon /icon-192.png is outside /Choudo/']);
    expect(distProblems({ ...clean, manifest: { ...manifest, start_url: '/' } })).toEqual([
      'manifest: start_url / is outside /Choudo/',
    ]);
  });

  it('flags a missing service worker', () => {
    expect(distProblems({ ...clean, files: files.filter((f) => f !== 'sw.js') })).toEqual(['sw.js is missing']);
  });

  it('flags a service worker that was not stamped by the build', () => {
    expect(distProblems({ ...clean, swSource: "const BUILD = { cache: 'choudo-dev', precache: ['./'] };" })).toEqual([
      'sw.js still has its dev cache name: the build did not stamp it',
      'sw.js does not precache assets/index-abc.js',
    ]);
  });

  it('flags dev-only files', () => {
    expect(distProblems({ ...clean, files: [...files, 'landmarks.html', 'dev/landmarks.html'] })).toEqual([
      'landmarks.html is dev-only and must not ship',
      'dev/landmarks.html is dev-only and must not ship',
    ]);
  });

  it('flags a local-only photo', () => {
    expect(distProblems({ ...clean, files: [...files, 'garments/ryo-navy-graphic-tee-front.png'] })).toEqual([
      'garments/ryo-navy-graphic-tee-front.png is local-only and must not ship',
    ]);
  });

  it('flags a missing privacy policy or support page (the App Store links to both)', () => {
    const without = files.filter((f) => f !== 'privacy.html' && f !== 'support.html');
    expect(distProblems({ ...clean, files: without, pages: {} })).toEqual(['privacy.html is missing', 'support.html is missing']);
  });

  it('flags a page that does not link back to the app', () => {
    const lost = { ...pages, 'support.html': '<!doctype html><html><body>Support</body></html>' };
    expect(distProblems({ ...clean, pages: lost })).toEqual(['support.html does not link back to the app (href="./")']);
  });

  it('flags Test-mode text in a built script', () => {
    const shipped = { 'assets/index-abc.js': 'const a="Add a measured garment";' };
    expect(distProblems({ ...clean, scripts: shipped })).toEqual([
      'assets/index-abc.js has Test mode\'s "Add a measured garment": dev-only code shipped',
    ]);
  });

  it('flags the link-fit test page\'s text in a built script', () => {
    const shipped = { 'assets/index-abc.js': 'const h="Link-fit test";' };
    expect(distProblems({ ...clean, scripts: shipped })).toEqual([
      'assets/index-abc.js has Test mode\'s "Link-fit test": dev-only code shipped',
    ]);
  });

  it("flags the link-fit page's photo buttons in a built script", () => {
    const shipped = { 'assets/index-abc.js': 'const b="Warp it anyway";' };
    expect(distProblems({ ...clean, scripts: shipped })).toEqual([
      'assets/index-abc.js has Test mode\'s "Warp it anyway": dev-only code shipped',
    ]);
  });

  describe('the sites the code names', () => {
    const service = 'https://choudo-fetch.example.workers.dev';
    const hosts = { allowed: ['choudo-fetch.example.workers.dev', 'image.uniqlo.com', 'www.w3.org'], service };
    const code = `fetch("${service}/uniqlo/"+c+"/size-chart");const ns="http://www.w3.org/2000/svg";const img="image.uniqlo.com";`;

    it('passes code that names only allowed sites and reads links through the service', () => {
      expect(distProblems({ ...clean, scripts: { 'assets/index-abc.js': code }, hosts })).toEqual([]);
    });

    it('flags any other site, once per site', () => {
      const leaky = `${code}fetch("https://tracker.example.com/a");fetch("https://tracker.example.com/b");`;
      expect(distProblems({ ...clean, scripts: { 'assets/index-abc.js': leaky }, hosts })).toEqual([
        'assets/index-abc.js names tracker.example.com, which is not an allowed site (scripts/dist-check.mjs)',
      ]);
    });

    it('flags a build that reads links from anywhere but the fetch service', () => {
      const local = code.replace(service, 'http://localhost:8787');
      expect(distProblems({ ...clean, scripts: { 'assets/index-abc.js': local }, hosts })).toEqual([
        `no script reads links through the fetch service at ${service} (VITE_FETCH_BASE set for a production build?)`,
      ]);
    });
  });
});

describe('distProblems: link previews', () => {
  const siteUrl = 'https://trychoudo.com/';
  const tags = `<meta name="description" content="Enter your bust, waist and hips, or a size you already wear, and see your size at each shop." />
<meta property="og:type" content="website" />
<meta property="og:title" content="Choudo: know your size before you buy" />
<meta property="og:description" content="Enter your bust, waist and hips, or a size you already wear, and see your size at each shop." />
<meta property="og:url" content="https://trychoudo.com/" />
<meta property="og:image" content="https://trychoudo.com/og-image.png" />
<meta name="twitter:card" content="summary_large_image" />`;
  const withTags = indexHtml.replace('</head>', `${tags}\n</head>`);
  const preview = { ...clean, indexHtml: withTags, files: [...files, 'og-image.png'], siteUrl };

  it('passes the tags with absolute addresses under the site', () => {
    expect(distProblems(preview)).toEqual([]);
  });

  it('flags each missing tag', () => {
    expect(distProblems({ ...preview, indexHtml })).toEqual([
      'index.html has no description (link previews)',
      'index.html has no og:type (link previews)',
      'index.html has no og:title (link previews)',
      'index.html has no og:description (link previews)',
      'index.html has no og:url (link previews)',
      'index.html has no og:image (link previews)',
      'index.html has no twitter:card (link previews)',
    ]);
  });

  it('flags a relative og:image or og:url, and an image not in dist/', () => {
    const relative = withTags.replace('content="https://trychoudo.com/og-image.png"', 'content="og-image.png"').replace('content="https://trychoudo.com/"', 'content="./"');
    expect(distProblems({ ...preview, indexHtml: relative })).toEqual([
      'index.html: og:url ./ is not https://trychoudo.com/',
      'index.html: og:image og-image.png is not an absolute URL under https://trychoudo.com/',
    ]);
    expect(distProblems({ ...preview, files })).toEqual(['index.html: og:image https://trychoudo.com/og-image.png is not in dist/']);
  });

  it('the real index.html has every tag, under the real site address', async () => {
    const { readFile } = await import('node:fs/promises');
    const { PAGES_BASE, PAGES_URL } = await import('../build/pagesBase.ts');
    expect([PAGES_BASE, PAGES_URL]).toEqual(['/', siteUrl]);
    const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
    // Its meta tags only (its other URLs are rewritten under the base by the build).
    const metas = html.match(/<meta [^>]*>/g).join('\n');
    expect(distProblems({ ...preview, indexHtml: indexHtml.replace('</head>', `${metas}\n</head>`), siteUrl: PAGES_URL })).toEqual([]);
  });
});

describe('DEV_ONLY_TEXT', () => {
  it("holds the link-fit page's model-photo text", () => {
    for (const t of ['Cut the top out of this photo', 'Cutting out the top…', 'Too much of the top is hidden', 'No top found in this photo.', 'Filled in:']) {
      expect(DEV_ONLY_TEXT).toContain(t);
    }
  });

  describe('brand products', () => {
    const product = { id: 'edikted:1', url: 'https://edikted.com/products/lace-top' };
    const shipped = { 'assets/index-abc.js': 'const p=[{id:"edikted:1",url:"https://edikted.com/products/lace-top"}]' };

    it('fails a build that has them while the flag is off', () => {
      expect(distProblems({ ...clean, scripts: shipped, brandFeed: { on: false, products: [product] } })).toEqual([
        'assets/index-abc.js has brand products (edikted:1), but BRAND_FEED_ON_WEB is off',
      ]);
    });

    it('passes one without them, or with the flag on', () => {
      expect(distProblems({ ...clean, scripts: { 'assets/index-abc.js': '' }, brandFeed: { on: false, products: [product] } })).toEqual([]);
      expect(distProblems({ ...clean, scripts: shipped, brandFeed: { on: true, products: [product] } })).toEqual([]);
    });

    it('fails a photo from a site that isn’t allowed', () => {
      const scripts = { 'assets/index-abc.js': 'const s="https://svc.test";const p="https://photos.example.com/a.jpg"' };
      expect(distProblems({ ...clean, scripts, brandFeed: { on: true, products: [product] }, hosts: { allowed: ['svc.test', 'cdn.shopify.com'], service: 'https://svc.test' } })).toEqual([
        'assets/index-abc.js names photos.example.com, which is not an allowed site (scripts/dist-check.mjs)',
      ]);
    });
  });

  describe('affiliate links', () => {
    const privacyWith = (text) => ({ ...clean.pages, 'privacy.html': `<html><body>${text}<a href="/">Choudo</a></body></html>` });

    it('fails the brand feed on before any brand carries a tag', () => {
      expect(distProblems({ ...clean, brandFeed: { on: true, products: [] }, affiliate: { tagged: [] } })).toEqual([
        'BRAND_FEED_ON_WEB is on, but no brand has an affiliate program yet (core domain/links/affiliate.ts)',
      ]);
    });

    it('fails a tagged brand while privacy.html says nothing about a commission', () => {
      expect(distProblems({ ...clean, pages: privacyWith('No data leaves your device.'), affiliate: { tagged: ['edikted'] } })).toContain(
        'privacy.html must say Choudo may earn a commission before affiliate links ship',
      );
    });

    it('passes with no tags and the feed off, or a tag and the commission line', () => {
      expect(distProblems({ ...clean, brandFeed: { on: false, products: [] }, affiliate: { tagged: [] } })).toEqual([]);
      const tagged = distProblems({ ...clean, pages: privacyWith('Choudo may earn a commission when you buy.'), affiliate: { tagged: ['edikted'] } });
      expect(tagged.filter((p) => /commission|affiliate/.test(p))).toEqual([]);
    });
  });
});
