# Contact delivery and privacy operations

Prepared November 20, 2026.

## Delivery configuration

Deploy through this repository's existing GitHub main → Vercel integration.
Set both server-only production variables before deploying the handler:

- `RESEND_API_KEY`: a sending key for the Resend account owning the verified domain.
- `CONTACT_FROM_EMAIL`: a plain email address on that verified domain. The handler
  adds the `58Nights Media` display name. Never use a visitor address here.

The recipient is fixed in code as `info@mattisco.com`; obsolete `NOTIFY_EMAIL`
settings no longer redirect delivery. The visitor's validated address is sent in
Resend's REST `reply_to` field. The handler rejects missing sender configuration
and Resend's test domain, returns the public email fallback, and never logs
message contents. Browser failure and timeout paths preserve the entered message.

Coordinate domain verification with the Mattisco.com project. Use only the DNS
records returned by Resend for the selected domain/subdomain. Do not replace
existing legitimate senders' SPF/DKIM records, create duplicate SPF records, or
apply restrictive DMARC policies without completing the shared sender inventory.

## Verified privacy inventory

Source inspection confirms Vercel hosting/function, Resend delivery, Vercel Web
Analytics script, remote Google Fonts, and lazy-loaded Spotify frames. No
application database, inquiry analytics events, or mailbox-deletion job exists in
this repository. The in-memory IP limiter expires entries after ten minutes and
cleans expired entries on later requests; worker restarts also discard entries.
The coordinating Mattisco project verified Google Workspace receipt at info@mattisco.com and a reply from its existing mailbox on November 20. No mailbox retention deadline or provider account setting has been assumed.

Provider references reviewed:

- https://resend.com/docs/api-reference/emails/send-email (`reply_to` REST field)
- https://resend.com/docs/dashboard/domains/introduction (verified sender domain)
- https://vercel.com/docs/analytics/privacy-policy (aggregate metrics, daily hashes)

## Validation

Run `node scripts/update-csp.mjs` and `node --test tests/*.test.mjs`.
The 28 passing checks cover server validation, origin controls, rate limiting,
provider errors, sender/recipient/reply fields, all production and category
prefills, client validation, success reset, and preservation after provider,
network, malformed-response, timeout, and rate-limit failures. Tests mock delivery.

Local browser checks: required inputs focus correctly; production and category
prefill coexist; failure leaves the message and re-enables sending; phone form at
390px and privacy at 320px have no horizontal overflow. Privacy uses the existing
site header/footer, skip link, heading structure, focus styling and typography.

Pre-deploy live check: all 55 existing production, toolkit and download paths
returned 200. New privacy route is not expected to exist until deployment.

Before reporting delivery complete, send a clearly labelled production inquiry,
record provider delivery status and received message headers, verify From and
Reply-To, and exercise Reply from the inquiry mailbox. An HTTP success alone is
provider acceptance, not inbox delivery. Recheck production/privacy routes, public
address, security policy hashes, downloads and credits after deployment.
