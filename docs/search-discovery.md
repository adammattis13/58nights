# Search and AI discovery

Implemented October 22, 2026.

- All nine public pages have unique titles and descriptions, canonical URLs,
  Open Graph metadata, Twitter cards, and explicit large-image/snippet permissions.
- Canonical directory URLs end in `/`. Permanent redirects consolidate slashless
  and `index.html` aliases. They target only known public pages; the POST contact
  endpoint and downloadable files are not redirected.
- sitemap.xml lists only canonical pages, with the actual content revision date.
  Update lastmod after meaningful changes, not on every deploy or daily refresh.
- robots.txt keeps public pages and downloads available under the shared crawler
  rule, including search and AI search bots. Existing training-crawler policy is
  unchanged. API routes are disallowed. API and development-document paths carry
  noindex headers; the custom 404 retains its noindex meta tag.
- JSON-LD connects Organization, Person, WebSite, WebPage/CollectionPage, services,
  production series, selected episodes, books, downloadable tools, and breadcrumbs.
  Earlier hosting work retains its original publisher. No fabricated ratings,
  prices, local address, episode dates, or audience metrics are included.
- The visible questions and answers explain company services, authorship, listening
  access, and toolkit use. No FAQ rich-result eligibility is asserted.

Google's AI features use the same crawlability, helpful-content, and technical SEO
foundations as ordinary search. They do not require a special AI file or schema:
https://developers.google.com/search/docs/appearance/ai-features

Canonical guidance:
https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls

## Maintain and verify

1. Keep structured data consistent with visible content and verified credits.
2. After JSON-LD changes, run `npm run update:csp`, followed by `npm test`.
3. Check live canonical pages (200), aliases (308), unknown routes (404), sitemap,
   robots, noindex headers, security headers, and downloads after deployment.
4. Monitor indexing, query performance, and sitemap processing in Google Search
   Console and Bing Webmaster Tools when account access is available. No search
   verification token was invented, and no account-level submission is claimed.
5. Use live rich-result/schema validation for relevant enhancements after content
   changes. Local tests check syntax, graph references, metadata, links, counts,
   and routing configuration; they do not establish Google feature eligibility.

Search engines and AI services control crawling, indexing, ranking, and citations.
Deployment establishes the site's signals, not a guaranteed search placement.
