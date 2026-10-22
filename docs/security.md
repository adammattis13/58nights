# Security operations

The site serves static HTML and a Node.js contact function. It has no PHP runtime
or PHP dependencies. PHP security updates apply separately to any other hosted
services that use PHP.

## Contact endpoint

Only HTTPS origins for 58nights.com, www.58nights.com, and the exact VERCEL_URL
are allowed. Localhost is permitted only outside production and Vercel. Origin
checks protect browser requests; they do not authenticate a caller or stop bots.

The endpoint accepts JSON objects only, caps the parsed body at 48 KiB, validates
field types and lengths, escapes email HTML, and limits provider requests to eight
seconds. Vercel's platform request limit still applies before application parsing.
The honeypot remains in place. Delivery failures do not log submission content or
provider response bodies.

Each warm function worker permits five attempts per IP per ten minutes. The map
expires entries and caps its size. This is best-effort protection: cold starts,
multiple workers, regions, and distributed clients can bypass a per-worker limit.

**Production follow-up:** configure a Vercel WAF rule matching POST /api/contact,
rate limited by client IP to five requests per ten minutes (or the nearest supported
window). This must be configured in the hosting account; a Git push does not create
that rule. Review usage and provider spending limits. Do not describe the local
limiter as shared enforcement or bot verification.

See https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting.

## Browser policy

vercel.json applies CSP, anti-framing, MIME sniffing prevention, referrer policy,
and camera/microphone/location restrictions. CSP permits same-origin JavaScript,
Google Fonts, Vercel Analytics ingestion, and hashes for existing inline JSON-LD.
Inline styles remain allowed for the toolkit pages. Update the CSP hashes when
editing inline structured data; do not enable unsafe-inline for scripts.

## Validation

Run `npm test` with Node.js 20 or newer. Tests mock all email delivery. After
deployment, inspect response headers on the homepage and toolkit pages and test
contact delivery with a real, authorized submission. Verify the WAF rule separately
in Vercel. No production email submissions are made by the automated tests.
