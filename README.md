# TBH One

Tell One, Bring One, Help One. Production: **https://tbhone.com/**

| Folder | What | Deployed to |
|---|---|---|
| `frontend/` | Next.js 15 website (static export). See `frontend/README.md` | `public_html/` |
| `backend/` | Laravel 12 + Sanctum API at `/api/v1`. See `backend/ENV-VALUES.md` | `/home/<user>/tbh-api/` (outside the web root); only `index.php` and `.htaccess` go in `public_html/api/` |
| `docs/` | Requirements, handoff notes, audit checklist, careers notes | |

## Rules

- Never commit secrets: `.env`, API keys, Zoho tokens, database passwords. Use the server's `.env` and the CI secret store.
- The backend runs on PHP 8.2 (`/usr/local/php82/bin/php` on the server; the default `php` there is 7.4).
- `backend/vendor/` is not committed. CI installs it with `composer install --no-dev`.
