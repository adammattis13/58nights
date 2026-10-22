import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
const root = new URL('../', import.meta.url);
function htmlFiles(dir) {
  return readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
    if (entry.name.startsWith('.') || entry.name === 'node_modules') return [];
    const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    return entry.isDirectory() ? htmlFiles(file) : entry.name.endsWith('.html') ? [file] : [];
  });
}
const pages = htmlFiles(root).filter(file => !file.pathname.endsWith('/404.html')).map(file => {
  const html = readFileSync(file,'utf8');
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)[1];
  return {file,html,canonical,graph:JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph']};
});
const sitemap = readFileSync(new URL('sitemap.xml',root),'utf8');
test('every indexable page has one unique title, description, canonical and complete share metadata', () => {
  const titles=new Set();
  for(const {file,html,canonical} of pages) {
    const title=[...html.matchAll(/<title>(.*?)<\/title>/g)];
    assert.equal(title.length,1,file.pathname);
    assert.ok(!titles.has(title[0][1]),file.pathname);titles.add(title[0][1]);
    assert.equal([...html.matchAll(/<meta name="description"/g)].length,1,file.pathname);
    assert.equal([...html.matchAll(/<link rel="canonical"/g)].length,1,file.pathname);
    assert.ok(canonical.startsWith('https://www.58nights.com/')&&canonical.endsWith('/'),canonical);
    assert.ok(!canonical.includes('?'),canonical);
    for(const field of ['og:title','og:description','og:url','og:image','og:image:alt'])assert.ok(html.includes(`property="${field}"`),`${file.pathname}: ${field}`);
    for(const field of ['twitter:card','twitter:title','twitter:description','twitter:image','twitter:image:alt'])assert.ok(html.includes(`name="${field}"`),`${file.pathname}: ${field}`);
    assert.ok(html.includes('max-image-preview:large'),file.pathname);
    assert.ok(!html.includes('content="noindex'),file.pathname);
  }
});
test('sitemap exactly matches canonical pages and permanent aliases terminate at canonical destinations', () => {
  const urls=[...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(urls.sort(),pages.map(p=>p.canonical).sort());
  const config=JSON.parse(readFileSync(new URL('vercel.json',root),'utf8'));
  for(const rule of config.redirects) {
    assert.equal(rule.permanent,true);
    assert.notEqual(rule.source,rule.destination);
    assert.ok(pages.some(p=>new URL(p.canonical).pathname===rule.destination));
    assert.ok(!config.redirects.some(next=>next.source===rule.destination));
    assert.ok(!rule.source.startsWith('/api/'));
  }
  for(const page of pages) if(new URL(page.canonical).pathname!=='/') assert.ok(config.redirects.some(rule=>rule.source===new URL(page.canonical).pathname.slice(0,-1)));
});
test('structured data identifies pages, authors and content with no unresolved local entity references', () => {
  const definitions=new Set();const references=[];
  function collect(node) {
    if(!node||typeof node!=='object')return;
    if(node['@id']) {
      if(node['@type'])definitions.add(node['@id']);
      else references.push(node['@id']);
    }
    for(const value of Object.values(node))if(Array.isArray(value))value.forEach(collect);else collect(value);
  }
  for(const {canonical,graph} of pages) {
    graph.forEach(collect);
    const page=graph.find(n=>n['@id']===canonical+'#webpage');
    assert.equal(page.url,canonical);assert.ok(page.mainEntity);
    assert.ok(graph.some(n=>n['@type']==='WebSite'));
    assert.ok(graph.some(n=>n['@id']==='https://www.58nights.com/#organization'));
    if(new URL(canonical).pathname!=='/')assert.ok(graph.some(n=>n['@type']==='BreadcrumbList'));
  }
  for(const ref of references)if(ref.startsWith('https://www.58nights.com/'))assert.ok(definitions.has(ref),`Unresolved: ${ref}`);
});
test('toolkit schema covers exactly the visible downloadable tools with correct file formats', () => {
  for(const slug of ['impact','performance']) {
    const {graph,html}=pages.find(p=>p.canonical.endsWith('/'+slug+'/'));
    const cards=[...html.matchAll(/<article class="card">[\s\S]*?<a class="dl"[^>]*href="([^"]+)"/g)].map(m=>'https://www.58nights.com'+m[1]);
    const docs=graph.filter(n=>['DigitalDocument','SpreadsheetDigitalDocument'].includes(n['@type']));
    assert.deepEqual(docs.map(d=>d.encoding.contentUrl).sort(),cards.sort());
    assert.equal(graph.find(n=>n['@type']==='ItemList').numberOfItems,cards.length);
    for(const doc of docs){assert.equal(doc.isAccessibleForFree,true);assert.ok(doc.encoding.encodingFormat.includes(doc.url.endsWith('.xlsx')?'spreadsheetml':'wordprocessingml'));}
    assert.ok(html.includes('Using the toolkit'));
  }
});
test('crawling rules keep public content discoverable while non-content routes and errors are excluded', () => {
  const robots=readFileSync(new URL('robots.txt',root),'utf8');
  assert.match(robots,/User-agent: \*\nAllow: \/\nDisallow: \/api\//);
  assert.ok(robots.includes('Sitemap: https://www.58nights.com/sitemap.xml'));
  assert.ok(!/GPTBot|Google-Extended/.test(robots));
  assert.ok(readFileSync(new URL('404.html',root),'utf8').includes('name="robots" content="noindex"'));
  const config=JSON.parse(readFileSync(new URL('vercel.json',root),'utf8'));
  for(const route of ['/api/(.*)','/docs/(.*)','/scripts/(.*)','/tests/(.*)'])assert.ok(config.headers.some(rule=>rule.source===route&&rule.headers.some(h=>h.key==='X-Robots-Tag'&&h.value.includes('noindex'))));
});
