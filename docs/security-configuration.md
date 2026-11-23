# Security configuration

- Set `CLERK_AUTHORIZED_ORIGINS` to a comma-separated list of exact application origins (scheme, host and port, with no path or trailing slash). Sign-in verification fails closed when the list is empty. Cross-origin API clients also need their origins in `CORS_ORIGINS`.
- Vite listens on localhost by default. A managed preview that requires network access can set `VITE_DEV_HOST` and list its specific DNS names in `VITE_DEV_ALLOWED_HOSTS`. Serve the production build in production.
- Keep `EMERGENT_LLM_KEY` on the backend. AI requests require an authenticated account and share limits across chat and voice (10 requests per minute and 100 per UTC day per user, plus 1,000 per UTC day across the service). The voice upload limit is 5 MiB for WebM, MP4 and WAV.
- Old tutor history has no authenticated owner and is excluded from future conversations. Existing profile history remains available. Browser games are saved as practice history and no longer award XP, achievements, public wins or rating.
- After editing the Academy curriculum, run `node scripts/generate-academy-catalog.mjs` and commit the generated backend catalog. The server checks quiz and puzzle moves and computes XP and chapter completion itself.
