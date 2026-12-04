# Changelog

## 0.2.0 (unreleased)

- Adapt screenshot JSON URLs with credential-free, bounded PNG downloads; retain byte-returning screenshot methods.
- Add generic JSON and multi-format captures, new extraction/cache options and Similar Sites.
- Start saved cloud profiles without proxy overrides; accept summary responses, nullable CDP URLs and pending stops.
- Add profile update/delete, filters, CDP endpoint and connection-bound file upload/download methods.
- Reject removed launch calls with migration guidance; use a 160-second default HTTP budget.
- Update examples, installation guidance, credential redaction and contract tests.
- See MIGRATION.md for public type changes and source-install instructions.

## 0.1.0

- Rendered HTML, Markdown, and Readability article JSON.
- PNG screenshots with viewport and selector options.
- SPA template catalog, inspection, and typed extraction.
- Remote CDP creation, listing, deletion, discovery, and live-control token issuance.
- Persistent cloud browser creation, listing, status, start, stop, and launch.
- Native fetch, TypeScript declarations, ESM/CommonJS builds, bounded deadlines, cancellation, and credential-redacted API errors.
