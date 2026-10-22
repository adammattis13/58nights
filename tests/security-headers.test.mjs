import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
const root = new URL('../', import.meta.url);
const config = JSON.parse(readFileSync(new URL('vercel.json', root), 'utf8'));
const headers = Object.fromEntries(config.headers.find(rule => rule.source === '/(.*)').headers.map(h => [h.key, h.value]));
test('global security headers restrict scripts, embedding, and MIME sniffing', () => {
    assert.equal(headers['X-Frame-Options'], 'DENY');
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
    const csp = headers['Content-Security-Policy'];
    for (const directive of ["default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"]) assert.ok(csp.includes(directive));
    assert.ok(!csp.split(';').find(d => d.trim().startsWith('script-src')).includes('unsafe-inline'));
    assert.equal(config.headers.filter(rule => rule.source.includes('/toolkit/')).length, 2);
});
function htmlFiles(dir) {
    return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        if (entry.name.startsWith('.')) return [];
        const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
        return entry.isDirectory() ? htmlFiles(url) : entry.name.endsWith('.html') ? [url] : [];
    });
}
test('CSP permits every existing inline structured-data block and local script', () => {
    for (const file of htmlFiles(root)) {
        const html = readFileSync(file, 'utf8');
        for (const [, attributes, content] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
            if (/\bsrc=/.test(attributes)) {
                assert.match(attributes, /src="\/(?!\/)/, file.pathname);
            } else if (content.trim()) {
                const hash = createHash('sha256').update(content).digest('base64');
                assert.ok(headers['Content-Security-Policy'].includes(`'sha256-${hash}'`), file.pathname);
            }
        }
    }
});
