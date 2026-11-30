# TBH One API — every `.env` value

The `.env` file lives in the app folder **`/home/<account>/tbh-api/.env`**, never inside `public_html`.
Start from `.env.example` (in the same folder), save it as `.env`, and fill in the values below.
After any change to `.env` the new value is used on the next request; nothing needs restarting.

## App

| Key | What it is | Where to get it | Example |
|---|---|---|---|
| `APP_NAME` | Name used in emails | Fixed | `"TBH One"` |
| `APP_ENV` | Must be production on the live server | Fixed | `production` |
| `APP_DEBUG` | Must be `false` live: `true` shows error details (and secrets) to visitors | Fixed | `false` |
| `APP_KEY` | Secret key that signs email links and encrypts data. Generate once, never change it later (changing it breaks open reset/verification links) | Generate it yourself, see below | `base64:3q2+7w...44 characters...=` |
| `APP_URL` | Public address of the API | Fixed | `https://tbhone.com/api` |
| `FRONTEND_URL` | The website; email links (password reset, "email confirmed") point here | Fixed | `https://tbhone.com` |
| `APP_TIMEZONE` | Leave UTC. Dates are shown in WAT by the website | Fixed | `UTC` |
| `LOG_CHANNEL` / `LOG_LEVEL` | One log file per day in `tbh-api/storage/logs/`; only warnings and errors | Fixed | `daily` / `warning` |
| `PRIVACY_VERSION` | Version of the privacy notice members accept; saved with every consent. Change it when the published notice changes | Your legal adviser | `2026-11-06` |
| `TOKEN_EXPIRATION_MINUTES` | How long a sign-in lasts | Fixed (30 days) | `43200` |

**Generating `APP_KEY` without SSH or artisan** (any one of these, on your own computer):
- Windows PowerShell:
  `$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); 'base64:' + [Convert]::ToBase64String($b)`
- Git Bash, macOS or Linux: `echo "base64:$(openssl rand -base64 32)"`

Copy the whole output, including `base64:`, into `APP_KEY=`. Keep a copy somewhere safe (a password manager).

## Database (DirectAdmin → MySQL Management)

DirectAdmin **adds your account username in front** of the database name and the user name.
If your DirectAdmin username is `tbhone` and you type `api` for both, the real names are `tbhone_api` and `tbhone_api`.
Use the full prefixed names below.

| Key | What it is | Example |
|---|---|---|
| `DB_CONNECTION` | Fixed | `mysql` |
| `DB_HOST` | The database server; on DirectAdmin it is almost always the same machine | `localhost` |
| `DB_PORT` | Fixed | `3306` |
| `DB_DATABASE` | Full database name shown in MySQL Management | `tbhone_api` |
| `DB_USERNAME` | Full database user name shown in MySQL Management | `tbhone_api` |
| `DB_PASSWORD` | The password you set (or DirectAdmin generated) for that user | `p8#Lk2...` |

If you get "Connection refused" with `localhost`, try `127.0.0.1`.

`DB_TIMEZONE` is not needed: the connection always uses UTC (`+00:00`) for its own session, whatever the server clock (IST) says. The database server's own time-zone setting is not changed.

## Sessions, cache, queue (no Redis on shared hosting)

| Key | Value | Why |
|---|---|---|
| `SESSION_DRIVER` | `database` | Stored in the `sessions` table |
| `CACHE_STORE` | `database` | Stored in the `cache` table (rate limits, member count cache) |
| `QUEUE_CONNECTION` | `database` | Nothing is queued yet: emails and SMS are sent immediately, so no worker is needed |
| `FILESYSTEM_DISK` | `local` | |

## Email (SMTP from a DirectAdmin mailbox)

Create the mailbox first (deploy guide, step "Email"). Then:

| Key | What it is | Example |
|---|---|---|
| `MAIL_MAILER` | Fixed | `smtp` |
| `MAIL_SCHEME` | `smtps` for port 465 (SSL). For port 587 use `smtp` (STARTTLS) | `smtps` |
| `MAIL_HOST` | Your mail server. DirectAdmin shows it under E-mail Accounts → the account → "Mail settings"; usually `mail.<domain>` or the server hostname | `mail.tbhone.com` |
| `MAIL_PORT` | `465` (SSL) or `587` (STARTTLS) | `465` |
| `MAIL_USERNAME` | The full mailbox address | `noreply@tbhone.com` |
| `MAIL_PASSWORD` | The mailbox password you set | |
| `MAIL_FROM_ADDRESS` | Must be the same mailbox (SPF/DKIM only cover your own domain) | `noreply@tbhone.com` |
| `MAIL_FROM_NAME` | Sender name members see | `"TBH One"` |

If emails fail, `storage/logs/laravel-<date>.log` shows the SMTP error; registration still succeeds and the member can press "Resend email".

## SMS sign-in codes: Africa's Talking (FILL IN LATER; leave switched off for launch)

```
SMS_ENABLED=false
SMS_PROVIDER=africastalking
AT_USERNAME=
AT_API_KEY=
AT_SENDER_ID=
AT_ENVIRONMENT=sandbox
```

| Key | What it is | Example |
|---|---|---|
| `SMS_ENABLED` | Master switch | `false` until step 6 below |
| `SMS_PROVIDER` | `africastalking`; `log` only for local testing (it is refused in production) | `africastalking` |
| `AT_USERNAME` | The app username: always `sandbox` in the sandbox; your **app's** username (shown in the dashboard) in production | `sandbox` / `tbhone` |
| `AT_API_KEY` | API key from the dashboard (Settings → API Key). Sandbox and production keys are different. Shown only once; a new key can take a few minutes to start working | long random string |
| `AT_SENDER_ID` | Optional. Your **approved** alphanumeric sender ID (max 11 characters). Empty = Africa's Talking's default sender | `TBHOne` |
| `AT_ENVIRONMENT` | `sandbox` or `production`. Must match the username and key | `sandbox` |

The website shows the "Phone & code" sign-in tab **only when** `SMS_ENABLED=true` **and** all three of username, key and environment are filled in. You can check what the site sees at `https://tbhone.com/api/v1/config` (`"sms_enabled":true|false`). Changing `.env` takes effect on the next request; no rebuild of the website is ever needed.

**What the sandbox can and cannot do:** sandbox messages go to Africa's Talking's online **simulator** (dashboard → Launch Simulator), never to real phones. Use it to prove the connection works. Real phones need production.

**Sign-up order (start the slow part today):**
1. Create an account at africastalking.com and verify your email. You start in the sandbox (username `sandbox`).
2. Sandbox: generate a sandbox API key, set `AT_USERNAME=sandbox`, `AT_API_KEY=…`, `AT_ENVIRONMENT=sandbox`, `SMS_ENABLED=true`, then run the test below and watch the simulator.
3. Production: create a team and an app (its name is your production username), complete the business verification, top up the balance, and generate a production API key.
4. **Sender ID (takes the longest):** request an alphanumeric sender ID for Nigeria. For OTPs to reach numbers on the DND register, ask for it to be registered on the **transactional bind**. Africa's Talking's help centre lists: Nigerian Certificate of Incorporation, a valid ID, their contact-person form and a signed letter saying the messages are solicited, transactional OTPs; documents go to info@africastalking.com; minimum about **2 weeks** across all networks. Without the transactional bind, OTPs to DND numbers are silently dropped.
5. Switch: `AT_USERNAME=<your app username>`, `AT_API_KEY=<production key>`, `AT_SENDER_ID=<approved ID>`, `AT_ENVIRONMENT=production`.
6. Run the test, then `SMS_ENABLED=true`.

**Test SMS (no SSH):** DirectAdmin → Cron Jobs → add a one-time job 2 minutes ahead, then delete it afterwards:
`/usr/local/php82/bin/php /home/<user>/tbh-api/artisan sms:test +2348031234567 >> /home/<user>/tbh-api/storage/logs/sms-test.log 2>&1`
(use your own number). The log shows `status=…`, then `sent: status=Success code=101 messageId=ATXid_…` or `error: …`. In the Africa's Talking dashboard check **SMS → Outbox** (and the delivery status of that messageId); in the sandbox, open the simulator with the same number.

Rules built in: 6-digit codes, valid 10 minutes, stored only as a hash, 5 wrong tries, one code per minute and at most 5 per hour per number, 30 per hour per IP. Codes go only to **Nigerian mobile numbers (+234)**; others get "SMS codes can only be sent to Nigerian mobile numbers (+234). Members abroad: please sign in with your email and password."

**Diaspora members** sign in with email and password. Offering them SMS later needs international SMS enabled and priced on your Africa's Talking account, sender-ID rules per destination country, and a change to `App\Support\Phone::isNigerianMobile`.

## Optional

| Key | When to use |
|---|---|
| `TRUSTED_PROXIES` | Only if you put Cloudflare or another proxy in front of the site, so rate limits see the real visitor IP |
| `LIMIT_REGISTER_PER_IP` | Sign-ups per IP per hour (default 20). Raise it if a training event signs many people up from one Wi-Fi |
| `LIMIT_LOGIN_PER_IP` | Sign-in requests per IP per minute (default 20) |

## Online contributions: Paystack — added 1 December 2026

| Setting | Value | Where it comes from |
|---|---|---|
| `PAYSTACK_SECRET_KEY` | `sk_test_…` first, then `sk_live_…` | Paystack dashboard → Settings → API Keys & Webhooks. Never paste it in chat, email or the repository. |
| `ONLINE_PAYMENT_MIN_NAIRA` | `500` | Smallest single payment |
| `ONLINE_PAYMENT_MAX_NAIRA` | `10000000` | Largest single payment |

- Empty key = online payments switched off: project pages say contributions open soon.
- A **test** key (`sk_test_…`) shows "Test mode: no real money" on the payment form. Pay with Paystack's test cards.
- In Paystack → Settings → API Keys & Webhooks, set the **Webhook URL** to `https://tbhone.com/api/v1/paystack/webhook`
  (the same for test and live). Paystack signs every webhook with the secret key; unsigned calls are refused.
- Every paid checkout becomes a row in the Finance ledger. Money from abroad (declared country or card country) and
  totals of ₦1,000,000+ in a month are **held** until a Finance user clears them (`CONTRIBUTION_ID_CHECK_NAIRA`,
  `CONTRIBUTION_LEGAL_REVIEW_NAIRA`). A rejected online payment must be refunded in the Paystack dashboard.

## Zoho CRM (Web-to-Lead, new members) — added 6 November 2026

New members are saved in our database first; a copy goes to Zoho **after** the member's page has already answered, so Zoho can never slow down or break sign-up. Every send is recorded in the `crm_sync` table; the cron job retries failures.

| Key | What it is | Example |
|---|---|---|
| `ZOHO_ENABLED` | Master switch. `false` = nothing is sent (rows marked `skipped`) | `false`, later `true` |
| `ZOHO_WEBFORM_URL` | Zoho's endpoint for your data centre (from the `fetch('https://…/crm/WebToLeadForm'` line in the form's source code). `crm.zoho.com` = USA | `https://crm.zoho.com/crm/WebToLeadForm` |
| `ZOHO_XNQSJSDP` | Organisation key: the `value` of the hidden input `name='xnQsjsdp'` in the form's source code | 64 hex characters |
| `ZOHO_XMIWTLD` | This form's key: the `value` of the hidden input `name='xmIwtLD'` | 96 hex characters |
| `ZOHO_ACTION_TYPE` / `ZOHO_RETURN_URL` | Hidden inputs `actionType` and `returnURL`; leave as is | `TGVhZHM=` / `null` |
| `ZOHO_MIN_PRIVACY_VERSION` | Only members whose membership consent has this privacy version **or later** are sent (the first notice that names Zoho). Older members stay `skipped` | `2026-11-06` |
| `ZOHO_FIELD_STATE`, `_LGA`, `_WARD` | Form field names for State of Residence, LGA of Residence, Ward (members living in Nigeria) | `LEADCF8`, `LEADCF6`, `LEADCF9` |
| `ZOHO_FIELD_COUNTRY` | Country (members living abroad only) | `LEADCF17` |
| `ZOHO_FIELD_LANGUAGE`, `_FIRST_ACTION` | Preferred language; which action first | `LEADCF19`, `LEADCF20` |
| `ZOHO_FIELD_FAMILY_STATE`, `_FAMILY_LGA` | Diaspora: the family's Nigerian state/LGA. **Empty = not sent** (the colleague creates these fields first) | `LEADCF21` |
| `ZOHO_FIELD_MEMBER_ID`, `_CONSENT_AT`, `_PRIVACY_VERSION` | Optional fields; empty = not sent | `LEADCF23` |
| `ZOHO_FIELD_LEAD_SOURCE` | The name of the hidden Lead Source field, if added to the form. **Use quotes** because of the space | `"Lead Source"` |
| `ZOHO_LEAD_SOURCE_VALUE` | The value sent in it; quotes because of the spaces | `"TBH One website"` |

**Quotes:** any value containing a space must be in double quotes (`ZOHO_FIELD_LEAD_SOURCE="Lead Source"`). An unquoted space makes the whole `.env` invalid and the API stops working (error 500).

**Values** that must match Zoho picklists exactly (language names, the three "which action first" values) are in `tbh-api/config/zoho.php`, section `values`: change one line there when Zoho's values change. **Password fields are never sent**, whatever is configured: the code drops `LEADCF16`, `LEADCF18` and any field whose name contains "password".

**Cron (every 5 minutes):** `/usr/local/php82/bin/php /home/<user>/tbh-api/artisan crm:sync >> /home/<user>/tbh-api/storage/logs/crm-sync.log 2>&1` (always the PHP 8.2 path: the plain `php` on this server is 7.4).

**Test lead:** one-time cron job 2 minutes ahead, then delete it: `/usr/local/php82/bin/php /home/<user>/tbh-api/artisan crm:test-lead >> /home/<user>/tbh-api/storage/logs/crm-test.log 2>&1`. It creates **TEST / TBH One connection test - delete me** (email `zoho-test+<number>@tbhone.com`); delete it in Zoho Leads and then from the Recycle Bin.

**Never put these keys** into the website, a chat or Git: only in `/home/<user>/tbh-api/.env`.

