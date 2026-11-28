# Deploying https://tbhone.com

Every merge to `main` deploys automatically through GitHub Actions (`.github/workflows/deploy.yml`) over FTP to the
DirectAdmin account. No SSH is needed. Pull requests are checked first by CI (`.github/workflows/ci.yml`).

## Where things live on the server

| Path (DirectAdmin account `tbhonecom`) | What | Written by the deploy? |
|---|---|---|
| `/home/tbhonecom/tbh-api/` | The Laravel API (app, `vendor/`, config) | Yes, except `.env`, `storage/` and `deploy/` |
| `/home/tbhonecom/tbh-api/.env` | Secrets and settings | **Never.** Edit by hand in File Manager |
| `/home/tbhonecom/tbh-api/storage/` | Logs, cache, backups | **Never** |
| `…/domains/tbhone.com/public_html/` | The website (static `.htm` pages, `.htaccess`) | Yes, except `api/`, `.well-known/`, `cgi-bin/` |
| `…/public_html/api/` | `index.php` and `.htaccess` of the API | Yes (these two files) |

## One-time setup

1. **FTP account for the deploy.** DirectAdmin → FTP Management → create an account (for example `deploy@tbhone.com`)
   with **User** access (the whole account, because the deploy writes both `tbh-api/` and `public_html/`). Use a long
   random password.
2. **GitHub secrets.** In the repository: Settings → Secrets and variables → Actions → **Secrets** → New:
   - `FTP_SERVER`: the FTP host (shown in DirectAdmin → FTP Management, often `ftp.tbhone.com` or the server name)
   - `FTP_USERNAME`: the full FTP user name, for example `deploy@tbhone.com`
   - `FTP_PASSWORD`: its password
3. **Optional variables** (same page → **Variables**), only if the defaults are wrong:
   - `FTP_PROTOCOL`: `ftps` (default; encrypted) or `ftp` if the server does not offer FTPS
   - `FTP_PORT`: default `21`
   - `FTP_WEB_DIR`: default `domains/tbhone.com/public_html/` (relative to the FTP account's home)
   - `FTP_API_DIR`: default `tbh-api/`
   - `SITE_URL`: default `https://tbhone.com`
4. **Cron.** The single cron line from the first deployment must stay in place (every minute):
   `/usr/local/php82/bin/php /home/tbhonecom/tbh-api/artisan schedule:run >> /home/tbhonecom/tbh-api/storage/logs/cron.log 2>&1`
5. **Branch protection** (recommended): Settings → Branches → protect `main`: require a pull request and the CI checks.

Until the three secrets exist, the Deploy workflow runs but skips itself with a notice.

## What one deploy does

The host closes an FTP session after about 30 minutes, which is not enough to upload the website's ~10,000 files one
by one. So the deploy uploads a handful of files and the server unpacks them itself:

1. **Build and upload** (GitHub Actions, about 10 minutes):
   - builds the API with production packages only, and the static site (`frontend/scripts/build-hosted.sh`: English at
     the root, every page as `.htm` because the host's LiteSpeed holds `.html` in its cache for about 149 seconds, the
     generated `.htaccess`, `version.txt`, and the release checks; any failed check stops the deploy before upload);
   - packs each into one archive with a list of its files: `api.tar.gz` + `api-files.txt`, `site.tar.gz` +
     `site-files.txt`;
   - uploads them over FTPS to `tbh-api/deploy/`, each under a temporary `.part` name and renamed when complete;
     then the two entry files to `public_html/api/`; and **last** `release.json` (the commit and both checksums).
2. **Install** (on the server, within a minute or two): the every-minute cron runs `php artisan tbh:deploy-unpack`,
   which
   - waits until both archives match their checksums;
   - refuses a release that would write `.env`, `storage/`, `deploy/` (API) or `api/`, `.well-known/`, `cgi-bin/`
     (website), and installs nothing in that case;
   - unpacks the API over `tbh-api/` and the website over `public_html/`;
   - deletes files that the previous release installed and this one no longer has (files it never installed, such as
     ones added by hand, are left alone);
   - logs to `tbh-api/storage/logs/deploy.log`. A failed release is parked as `tbh-api/deploy/release.failed`.
3. **Migrations:** the same cron then runs `php artisan tbh:deploy-migrate`, which
   - does nothing if there is nothing new;
   - **refuses** a migration that drops, renames or changes existing columns or tables (it writes
     `tbh-api/deploy/migrate.blocked` with the reason; run it by hand after a backup, then delete the file);
   - otherwise backs up every existing table the migration touches to `tbh-api/storage/app/backups/<time>/`, runs the
     migration, and logs everything to `tbh-api/storage/logs/deploy.log`.
4. **Live checks:** wait until `https://tbhone.com/version.txt` shows the new commit (up to 15 minutes), then check
   the home page, `/about`, `/api/v1/config`, `/api/v1/geo/states`, `sitemap.xml`, a 404 page, and that dotfiles are
   not served.

The server needs PHP's `phar` and `zlib` extensions (standard in DirectAdmin's PHP 8.2) and free disk space of about
three times the website archive while it unpacks.

## Rolling back

- **Website or API code:** revert the merge on `main` (GitHub → the pull request → Revert). The deploy then installs
  that version.
- **A deploy that never finished installing:** read `tbh-api/storage/logs/deploy.log` in File Manager. Check that the
  cron job runs every minute. Then re-run the Deploy workflow (Actions → Deploy → Run workflow).
- **A migration:** migrations are never rolled back automatically. The tables it touched were backed up as JSON lines in
  `tbh-api/storage/app/backups/<time>/`; restore by hand with the DirectAdmin backup or phpMyAdmin, following the SQL
  rules in `backend/database/sql/README.md`.

## Building or checking locally

```bash
cd frontend && npm run build:hosted      # writes frontend/out/ and runs the release checks
cd backend && php vendor/bin/phpunit     # backend tests (SQLite); CI repeats them on MariaDB
```

## First staff accounts

Staff dashboards need a role, granted to an existing member account with a one-off cron job (then delete the job):
`/usr/local/php82/bin/php /home/tbhonecom/tbh-api/artisan tbh:grant-role person@example.com national`
Roles: `national`, `finance`, `safeguarding` (add `--state=kano` for a state focal point; without it, the National
Safeguarding Lead), `state-coordinator --state=kano`, `dpo`, … After the first National user exists, further roles
are granted from the National dashboard (Users & roles).
