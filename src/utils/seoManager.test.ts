import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

  it('uses unified brand name 汉萌羊 HSK and enforces noindex on private routes', () => {
    assert.equal(SITE_NAME, '汉萌羊 HSK');

    const landing = getRouteSeoMeta('/gioi-thieu');
    assert.match(landing.title, /汉萌羊 HSK/);
    assert.equal(landing.robots, 'index, follow');
    assert.equal(landing.canonicalPath, '/gioi-thieu');
    assert.ok(Array.isArray(landing.jsonLd) && landing.jsonLd.length >= 2);

    for (const privatePath of ['/admin', '/giao-vien', '/giao-vien/soan-bai', '/bai-tap', '/ho-so', '/cai-dat']) {
      assert.equal(isPrivateSeoRoute(privatePath), true);
      assert.equal(getRouteSeoMeta(privatePath).robots, 'noindex, nofollow');
    }
  });

  it('index.html, sitemap.xml, and robots.txt match unified brand and domain with no hardcoded canonical mismatch', () => {
    const root = process.cwd();
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const sitemapXml = fs.readFileSync(path.join(root, 'public/sitemap.xml'), 'utf8');
    const robotsTxt = fs.readFileSync(path.join(root, 'public/robots.txt'), 'utf8');

    assert.match(indexHtml, /<title>汉萌羊 HSK/);
    assert.match(indexHtml, /property="og:site_name" content="汉萌羊 HSK"/);
    assert.doesNotMatch(indexHtml, /rel="canonical"[^>]*dondonhsk\.vn/i);

    assert.match(sitemapXml, /https:\/\/don-don-hsk\.vercel\.app\/gioi-thieu/);
    assert.doesNotMatch(sitemapXml, /https:\/\/dondonhsk\.vn/);

    assert.match(robotsTxt, /Sitemap:\s*https:\/\/don-don-hsk\.vercel\.app\/sitemap\.xml/);
    assert.match(robotsTxt, /Disallow:\s*\/admin/);
    assert.match(robotsTxt, /Disallow:\s*\/giao-vien/);
  });
});
