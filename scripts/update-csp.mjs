// Keep inline structured-data blocks allowed without permitting inline JavaScript.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const hashes = new Set();
function scan(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
    const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) scan(file);
    else if (entry.name.endsWith('.html')) {
      for (const [, attributes, content] of readFileSync(file, 'utf8').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (!/\bsrc=/.test(attributes) && content.trim()) {
          if (!/type="application\/ld\+json"/.test(attributes)) throw new Error(`Unexpected inline script: ${file.pathname}`);
          JSON.parse(content);
          hashes.add(`'sha256-${createHash('sha256').update(content).digest('base64')}'`);
        }
      }
    }
  }
}
scan(root);
const file = new URL('vercel.json', root);
const config = JSON.parse(readFileSync(file, 'utf8'));
const csp = config.headers.find(h => h.source === '/(.*)').headers.find(h => h.key === 'Content-Security-Policy');
csp.value = csp.value.replace(/script-src[^;]*/, `script-src 'self' ${[...hashes].join(' ')}`);
if (!csp.value.includes('frame-src ')) csp.value += '; frame-src https://open.spotify.com';
writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
console.log(`CSP updated for ${hashes.size} structured-data blocks.`);
