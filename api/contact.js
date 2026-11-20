function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const WINDOW_MS = 10 * 60 * 1000;
const MAX_BODY_BYTES = 48 * 1024;
// Best-effort per-worker limits; configure a Vercel WAF rule for shared enforcement.
const attempts = new Map();

function allowedOrigin(req) {
    const value = req.headers.origin ?? req.headers.referer;
    if (typeof value !== 'string') return false;
    try {
        const url = new URL(value);
        if (url.username || url.password) return false;
        const origins = new Set(['https://58nights.com', 'https://www.58nights.com']);
        if (process.env.VERCEL_URL) origins.add('https://' + process.env.VERCEL_URL);
        if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
            if (['localhost', '127.0.0.1'].includes(url.hostname)
                && ['http:', 'https:'].includes(url.protocol)) return true;
        }
        return origins.has(url.origin);
    } catch {
        return false;
    }
}

function throttle(req, res) {
    const now = Date.now();
    for (const [key, bucket] of attempts) {
        if (bucket.reset <= now) attempts.delete(key);
    }
    // Only trust forwarding headers when the function is behind Vercel's proxy.
    const forwarded = process.env.VERCEL ? req.headers['x-vercel-forwarded-for'] : undefined;
    const ip = typeof forwarded === 'string' ? forwarded.split(',')[0].trim()
        : req.socket?.remoteAddress || 'unknown';
    let bucket = attempts.get(ip);
    if (!bucket) {
        if (attempts.size >= 5000) {
            res.setHeader('Retry-After', '600');
            return true;
        }
        bucket = { count: 0, reset: now + WINDOW_MS };
        attempts.set(ip, bucket);
    }
    bucket.count++;
    if (bucket.count > 5) {
        res.setHeader('Retry-After', String(Math.ceil((bucket.reset - now) / 1000)));
        return true;
    }
    return false;
}

export default async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        return res.status(405).json({ success: false, error: 'Method not allowed' });
    }
    // Browser protection only: Origin is not authentication or bot verification.
    if (!allowedOrigin(req) || (req.headers['sec-fetch-site']
        && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
    }
    if (throttle(req, res)) {
        return res.status(429).json({ success: false, error: 'Too many requests. Please try again later.' });
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
        return res.status(415).json({ success: false, error: 'Content-Type must be application/json' });
    }
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body) || Buffer.isBuffer(body)) {
        return res.status(400).json({ success: false, error: 'Invalid request body' });
    }
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
        return res.status(413).json({ success: false, error: 'Request too large' });
    }
    const projectType = body.projectType ?? '';
    if (!['', 'Film & television', 'Audio & podcasts', 'Publishing & social', 'Collaboration'].includes(projectType)) {
        return res.status(400).json({ success: false, error: 'Invalid project type' });
    }
    const { company } = body;
    if (company !== undefined && typeof company !== 'string') {
        return res.status(400).json({ success: false, error: 'Invalid fields' });
    }
    if (company) {
        return res.status(200).json({ success: true, message: 'Message sent successfully' });
    }
    if (typeof body.name !== 'string' || typeof body.email !== 'string' || typeof body.message !== 'string'
        || body.name.length > 160 || body.email.length > 254 || body.message.length > 10000) {
        return res.status(400).json({ success: false, error: 'Invalid fields or field length' });
    }
    const name = body.name.trim();
    const email = body.email.trim();
    const message = body.message.trim();
    if (!name || !email || !message || /[\r\n\x00-\x1f\x7f]/.test(name)
        || !/^[^\s@<>"\x00-\x1f\x7f]+@[^\s@<>"\x00-\x1f\x7f]+\.[^\s@<>"\x00-\x1f\x7f]+$/.test(email)) {
        return res.status(400).json({ success: false, error: 'Invalid name, email, or message' });
    }
    // Server configuration only: never authenticate as the visitor or fall back to Resend's test domain.
    const sender = process.env.CONTACT_FROM_EMAIL?.trim();
    if (!process.env.RESEND_API_KEY || !sender
        || !/^[^\s@<>\"\x00-\x1f\x7f]+@[^\s@<>\"\x00-\x1f\x7f]+\.[^\s@<>\"\x00-\x1f\x7f]+$/.test(sender)
        || sender.toLowerCase().endsWith('@resend.dev')) {
        return res.status(503).json({ success: false, error: 'Contact service unavailable. Please email info@mattisco.com.' });
    }

    const safeProjectType = escapeHtml(projectType || 'Not specified');
    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeMessage = escapeHtml(message);

    try {
        const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            signal: AbortSignal.timeout(8000),
            headers: {
                'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                from: `58Nights Media <${sender}>`,
                to: 'info@mattisco.com',
                reply_to: email,
                subject: `New Contact: ${safeName}`,
                html: `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { border-bottom: 3px solid #d4872c; padding-bottom: 15px; margin-bottom: 20px; }
        .header h1 { margin: 0; color: #0a0a0c; font-size: 24px; }
        .field { margin-bottom: 15px; }
        .label { font-weight: 600; color: #666; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; }
        .value { margin-top: 4px; }
        .message { background: #f5f5f5; padding: 15px; border-left: 3px solid #d4872c; margin-top: 20px; }
        .footer { margin-top: 30px; padding-top: 15px; border-top: 1px solid #eee; font-size: 12px; color: #999; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>New Contact Form Submission</h1>
        </div>
        <div class="field">
            <div class="label">Name</div>
            <div class="value">${safeName}</div>
        </div>
        <div class="field">
            <div class="label">Email</div>
            <div class="value"><a href="mailto:${safeEmail}">${safeEmail}</a></div>
        </div>
        <div class="field">
            <div class="label">Project type</div>
            <div class="value">${safeProjectType}</div>
        </div>
        <div class="message">
            <div class="label">Message</div>
            <div class="value">${safeMessage.replace(/\n/g, '<br>')}</div>
        </div>
        <div class="footer">
            Sent from 58Nights Media contact form
        </div>
    </div>
</body>
</html>
                `
            })
        });

        if (!response.ok) {
            console.error('Contact delivery rejected:', response.status);
            throw new Error('Failed to send email');
        }

        res.status(200).json({ success: true, message: 'Message sent successfully' });
    } catch (err) {
        console.error('Contact delivery failed:', err.name);
        res.status(500).json({
            success: false,
            error: 'Failed to send email. Please try again or email info@mattisco.com.'
        });
    }
}
