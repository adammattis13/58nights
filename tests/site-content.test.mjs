import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
const root = fileURLToPath(new URL('../', import.meta.url));
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (e.name.startsWith('.') || e.name === 'node_modules') return [];
    const file = path.join(dir, e.name);
    return e.isDirectory() ? walk(file) : file.endsWith('.html') ? [file] : [];
  });
}
const pages = walk(root);
test('every local page link, image and stylesheet resolves; anchor destinations exist', () => {
  for (const file of pages) {
    const text = readFileSync(file, 'utf8');
    for (const [, attribute, raw] of text.matchAll(/\b(href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|data:)/.test(raw) || raw.startsWith('/_vercel/') || raw.startsWith('/api/')) continue;
      const url = new URL(raw.replaceAll('&amp;', '&'), 'https://local.test/' + path.relative(root, file));
      let dest = path.join(root, decodeURIComponent(url.pathname));
      assert.ok(existsSync(dest), `${file}: missing ${attribute}=${raw}`);
      if (statSync(dest).isDirectory()) dest = path.join(dest, 'index.html');
      assert.ok(existsSync(dest), `${file}: missing page ${raw}`);
      if (url.hash) assert.ok(readFileSync(dest, 'utf8').includes(`id="${url.hash.slice(1)}"`), `${file}: missing anchor ${raw}`);
    }
    assert.equal((text.match(/<h1\b/g) || []).length, 1, file);
    assert.equal((text.match(/<main\b/g) || []).length, 1, file);
  }
});
test('all toolkit cards and downloads remain available', () => {
  for (const [slug, count] of [['impact', 25], ['performance', 18]]) {
    const text = readFileSync(path.join(root, slug, 'index.html'), 'utf8');
    const cards = [...text.matchAll(/<article class="card">([\s\S]*?)<\/article>/g)];
    assert.equal(cards.length, count);
    for (const [, card] of cards) assert.match(card, /aria-label="Download [^"]+"/);
    assert.ok(text.includes('class="toolkit-nav"'));
    assert.ok(text.includes('class="worksheet-preview"'));
  }
});
test('contact options match validated server categories and Spotify frame is explicitly allowed', () => {
  const text = readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.equal((text.match(/name="projectType"/g) || []).length, 4);
  const config = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const csp = config.headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;
  assert.ok(csp.includes('frame-src https://open.spotify.com'));
  assert.ok(csp.includes("frame-ancestors 'none'"));
});
