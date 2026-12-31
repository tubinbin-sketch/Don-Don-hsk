import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MAX_ACTIVE_HSK_LEVEL } from './hskLevels';
import {
  DEFAULT_ORIGIN,
  SITE_NAME,
  getRouteSeoMeta,
  isPrivateSeoRoute,
  resolveSiteOrigin,
} from './seoManager';

describe('SEO Manager, Brand Consistency & Static SEO Assets', () => {
  it('resolves site origin from explicit envSiteUrl or falls back cleanly to deployed Vercel domain', () => {
    assert.equal(resolveSiteOrigin('https://custom.dondon.edu.vn/path?x=1'), 'https://custom.dondon.edu.vn');
    assert.equal(resolveSiteOrigin('not-a-url'), DEFAULT_ORIGIN);
    assert.equal(resolveSiteOrigin(''), DEFAULT_ORIGIN);
    assert.equal(DEFAULT_ORIGIN, 'https://don-don-hsk.vercel.app');
  });

  it('uses unified brand name Don Don HSK and enforces noindex on private routes', () => {
    assert.equal(SITE_NAME, 'Don Don HSK');

    const landing = getRouteSeoMeta('/gioi-thieu');
    assert.match(landing.title, /Don Don HSK/);
    assert.equal(landing.robots, 'index, follow');
    assert.equal(landing.canonicalPath, '/gioi-thieu');
    assert.ok(Array.isArray(landing.jsonLd) && landing.jsonLd.length >= 2);

    for (const privatePath of ['/admin', '/giao-vien', '/giao-vien/soan-bai', '/bai-tap', '/ho-so', '/cai-dat']) {
      assert.equal(isPrivateSeoRoute(privatePath), true);
      assert.equal(getRouteSeoMeta(privatePath).robots, 'noindex, nofollow');
    }
  });

  it('advertises the levels learners can actually select across the landing page and sharing cards', () => {
    const range = 'HSK 1–' + MAX_ACTIVE_HSK_LEVEL;
    for (const file of ['index.html', 'vite.config.ts', 'src/components/marketing/PublicLandingPage.tsx']) {
      const source = fs.readFileSync(path.join(process.cwd(), file), 'utf8');
      assert.ok(source.includes(range), file);
      assert.doesNotMatch(source, /HSK 1(?:[–-]| đến HSK )9/);
    }
    for (const route of ['/gioi-thieu', '/', '/doc', '/tu-dien', '/luyen-tap']) {
      const text = JSON.stringify(getRouteSeoMeta(route));
      assert.ok(text.includes(range), route);
      assert.doesNotMatch(text, /HSK 1(?:[–-]| đến HSK )9/);
    }
  });

  it('index.html, sitemap.xml, and robots.txt match unified brand and domain with no hardcoded canonical mismatch', () => {
    const root = process.cwd();
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const sitemapXml = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8');
    const robotsTxt = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf8');

    assert.match(indexHtml, /<title>Don Don HSK/);
    assert.match(indexHtml, /property="og:site_name" content="Don Don HSK"/);
    const schema = indexHtml.match(/<script id="dondon-route-jsonld"[^>]*>([^<]+)<\/script>/);
    assert.ok(schema);
    assert.deepEqual(getRouteSeoMeta('/').jsonLd, JSON.parse(schema[1]));
    assert.match(indexHtml, /id="dondon-route-jsonld" type="application\/ld\+json"/);
    assert.match(indexHtml, /<noscript>/);
    assert.doesNotMatch(indexHtml, /rel="canonical"[^>]*dondonhsk\.vn/i);

    assert.match(sitemapXml, /https:\/\/don-don-hsk\.vercel\.app\/<\/loc>/);
    assert.match(sitemapXml, /https:\/\/don-don-hsk\.vercel\.app\/gioi-thieu/);
    assert.match(sitemapXml, /https:\/\/don-don-hsk\.vercel\.app\/tu-dien/);
    assert.match(sitemapXml, /https:\/\/don-don-hsk\.vercel\.app\/hoc/);
    assert.match(sitemapXml, /https:\/\/don-don-hsk\.vercel\.app\/flashcard/);
    assert.match(sitemapXml, /https:\/\/don-don-hsk\.vercel\.app\/luyen-tap/);
    assert.doesNotMatch(sitemapXml, /https:\/\/dondonhsk\.vn/);

    assert.match(robotsTxt, /Sitemap:\s*https:\/\/don-don-hsk\.vercel\.app\/sitemap\.xml/);
    assert.match(robotsTxt, /Disallow:\s*\/admin/);
    assert.match(robotsTxt, /Disallow:\s*\/giao-vien/);
    assert.match(robotsTxt, /Disallow:\s*\/healthz/);
  });
});

describe('Screen titles and safe sharing metadata', () => {
  it('distinguishes open study screens while keeping query parameters out of canonical URLs', () => {
    const screens = ['', '?muc=ke-hoach', '?muc=tien-do', '?muc=gia-su', '?muc=gia-su&on=nghe', '?muc=buoi-hoc', '?muc=hoi-thoai', '?tranh', '?tranh=thu-vien'];
    const results = screens.map(search => getRouteSeoMeta('/', search));
    assert.equal(new Set(results.map(meta => meta.title)).size, screens.length);
    assert.ok(results.every(meta => meta.canonicalPath === '/'));
    assert.match(getRouteSeoMeta('/', '?tranh&muc=gia-su').title, /Học qua tranh/);
    assert.match(getRouteSeoMeta('/shadowing/', '?che-do=video').title, /video/);
    assert.match(getRouteSeoMeta('/shadowing', '?city=beijing&che-do=video').title, /thành phố/);
    assert.match(getRouteSeoMeta('/luyen-tap/sach/4/listening/').title, /Luyện nghe HSK 4/);
    assert.equal(getRouteSeoMeta('/luyen-viet').canonicalPath, '/viet-chu');
  });

  it('keeps private identifiers, unknown segments and free-form search out of metadata', () => {
    for (const path of ['/bai-tap/id_123', '/giao-vien/lop/id_123', '/luyen-tap/de-thi/id_123',
      '/luyen-tap/de-ca-nhan/id_123', '/luyen-tap/sach/id_123', '/id_123']) {
      const meta = getRouteSeoMeta(path, '?q=id_123');
      assert.match(meta.robots || '', /noindex/);
      assert.doesNotMatch(JSON.stringify(meta), /id_123/);
    }
    assert.deepEqual(getRouteSeoMeta('/tu-dien', '?q=id_123'), getRouteSeoMeta('/tu-dien'));
  });
});
