import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync(new URL('../api/contact.js', import.meta.url), 'utf8');
const { default: handler } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
process.env.NODE_ENV = 'production';
process.env.RESEND_API_KEY = 'test-only';
process.env.CONTACT_FROM_EMAIL = 'contact@58nights.com';
delete process.env.VERCEL;
let sequence = 0;
let sent = [];
globalThis.fetch = async (url, options) => {
    sent.push({ url, options, body: JSON.parse(options.body) });
    return { ok: true, status: 200 };
};
const valid = { name: 'Test', email: 'test@example.com', message: 'Hello' };
async function request({ body = valid, headers = {}, method = 'POST', ip = `test-${++sequence}` } = {}) {
    const res = { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; },
        status(n) { this.code = n; return this; }, json(data) { this.body = data; return this; } };
    await handler({ method, headers: { origin: 'https://www.58nights.com', 'content-type': 'application/json', ...headers },
        body, socket: { remoteAddress: ip } }, res);
    return res;
}

test('rejects unrelated origins, deceptive hosts, HTTP, localhost, and null origins in production', async () => {
    const before = sent.length;
    for (const origin of ['https://evil.vercel.app', 'https://evil.58nights.com', 'https://58nights.com.evil.test',
        'https://www.58nights.com@evil.test', 'http://58nights.com', 'http://localhost:3000', 'null', '']) {
        assert.equal((await request({ headers: { origin } })).code, 403, origin);
    }
    assert.equal(sent.length, before);
});
test('accepts exact deployment URL but not other Vercel deployments', async () => {
    process.env.VERCEL_URL = '58nights-preview.vercel.app';
    assert.equal((await request({ headers: { origin: 'https://58nights-preview.vercel.app' } })).code, 200);
    delete process.env.VERCEL_URL;
});
test('validates Referer only when Origin is absent; rejects cross-site fetches', async () => {
    assert.equal((await request({ headers: { origin: undefined, referer: 'https://www.58nights.com/page' } })).code, 200);
    assert.equal((await request({ headers: { origin: 'null', referer: 'https://www.58nights.com/' } })).code, 403);
    assert.equal((await request({ headers: { 'sec-fetch-site': 'cross-site' } })).code, 403);
});
test('rejects unsupported methods and content types', async () => {
    const res = await request({ method: 'GET' });
    assert.equal(res.code, 405);
    assert.equal(res.headers.Allow, 'POST');
    assert.equal((await request({ headers: { 'content-type': 'text/plain' } })).code, 415);
});
test('rejects invalid body shapes and types without sending email', async () => {
    const before = sent.length;
    for (const body of [null, [], 'bad', {}, { ...valid, name: {} }, { ...valid, email: [] },
        { ...valid, message: 42 }, { ...valid, company: {} }, { ...valid, name: '  ' },
        { ...valid, name: 'Test\r\nBcc: victim@example.com' }, { ...valid, email: 'x@example.com\r\nBcc:x@y.com' }]) {
        assert.equal((await request({ body })).code, 400);
    }
    assert.equal(sent.length, before);
});
test('enforces server-side field and UTF-8 body limits', async () => {
    for (const body of [{ ...valid, name: 'x'.repeat(161) }, { ...valid, email: 'x'.repeat(255) },
        { ...valid, message: 'x'.repeat(10001) }]) assert.equal((await request({ body })).code, 400);
    assert.equal((await request({ body: { ...valid, extra: 'x'.repeat(50000) } })).code, 413);
    assert.equal((await request({ body: { ...valid, message: 'x'.repeat(10000) } })).code, 200);
});
test('honeypot pretends success without sending email', async () => {
    const before = sent.length;
    assert.equal((await request({ body: { ...valid, company: 'bot' } })).code, 200);
    assert.equal(sent.length, before);
});
test('rate limits repeated submissions and ignores spoofed forwarding headers off Vercel', async () => {
    const ip = 'rate-limit-test';
    for (let n = 0; n < 5; n++) assert.equal((await request({ ip })).code, 200);
    const before = sent.length;
    const res = await request({ ip, headers: { 'x-forwarded-for': 'new-ip', 'x-vercel-forwarded-for': 'new-ip' } });
    assert.equal(res.code, 429);
    assert.ok(Number(res.headers['Retry-After']) > 0);
    assert.equal(sent.length, before);
});
test('uses Vercel-overwritten IP header on Vercel', async () => {
    process.env.VERCEL = '1';
    for (let n = 0; n < 5; n++) assert.equal((await request({ headers: { 'x-vercel-forwarded-for': '192.0.2.1' } })).code, 200);
    assert.equal((await request({ headers: { 'x-vercel-forwarded-for': '192.0.2.1' } })).code, 429);
    delete process.env.VERCEL;
});
test('escapes HTML, preserves reply address, sets timeout and disables caching', async () => {
    const res = await request({ body: { ...valid, name: '<Test>', message: '<img src=x>\nHello' } });
    assert.equal(res.code, 200);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    const delivery = sent.at(-1);
    assert.ok(delivery.body.html.includes('&lt;img src=x&gt;<br>Hello'));
    assert.equal(delivery.body.reply_to, valid.email);
    assert.equal(delivery.body.to, 'info@mattisco.com');
    assert.equal(delivery.body.from, '58Nights Media <contact@58nights.com>');
    assert.ok(delivery.options.signal instanceof AbortSignal);
});
test('optional project categories are validated and included in notification email', async () => {
    for (const projectType of ['Film & television', 'Audio & podcasts', 'Publishing & social', 'Collaboration']) {
        assert.equal((await request({ body: { ...valid, projectType } })).code, 200);
        assert.ok(sent.at(-1).body.html.includes(projectType.replaceAll('&', '&amp;')));
    }
    const before = sent.length;
    for (const projectType of [{}, [], 'Unexpected category', '<script>']) {
        assert.equal((await request({ body: { ...valid, projectType } })).code, 400);
    }
    assert.equal(sent.length, before);
});
test('missing provider credentials fail gracefully without a delivery', async () => {
    delete process.env.RESEND_API_KEY;
    const before = sent.length;
    assert.equal((await request()).code, 503);
    assert.equal(sent.length, before);
    process.env.RESEND_API_KEY = 'test-only';
});
test('recipient cannot be redirected by legacy configuration; sender requires configuration', async () => {
    process.env.NOTIFY_EMAIL = 'old@example.com';
    assert.equal((await request()).code, 200);
    assert.equal(sent.at(-1).body.to, 'info@mattisco.com');
    delete process.env.NOTIFY_EMAIL;
    const before = sent.length;
    for (const sender of ['', 'onboarding@resend.dev', 'bad\n@example.com', 'Name <x@example.com>']) {
        process.env.CONTACT_FROM_EMAIL = sender;
        assert.equal((await request()).code, 503);
    }
    assert.equal(sent.length, before);
    process.env.CONTACT_FROM_EMAIL = 'contact@58nights.com';
});

test('provider errors return generic responses', async () => {
    globalThis.fetch = async () => ({ ok: false, status: 429 });
    const res = await request();
    assert.equal(res.code, 500);
    assert.equal(res.body.success, false);
});
