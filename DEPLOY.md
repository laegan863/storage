# Deploying LaeDrive

To use LaeDrive from anywhere, it needs to run on a machine that's reachable over **HTTPS**. Two setups work well:

| Option                                                                      | Good for                                 | Files live on                                  |
| --------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------- |
| **A. Small VPS** (Hetzner, DigitalOcean, Vultr…) plus S3-compatible storage | Always on, nothing at home               | Cloudflare R2 or Backblaze B2 (cheap, durable) |
| **B. Home PC or NAS** plus Cloudflare Tunnel                                | Lots of storage on disks you already own | Your own disk                                  |

Both use the same app. The only difference is `DRIVE_DISK`.

---

## 1. Server requirements

- PHP 8.3+ with `pdo_sqlite` (or `pdo_mysql`), `gd`, `zip`, `fileinfo`, `intl`, `mbstring`
- Composer, and Node 20+ to build the frontend
- A web server (nginx or Caddy) with PHP-FPM, or Laravel Forge or Ploi to manage it

### PHP settings (`php.ini`)

```ini
upload_max_filesize = 16M      ; must be larger than DRIVE_CHUNK_SIZE (5 MB)
post_max_size = 16M
memory_limit = 512M            ; thumbnails of large photos
max_execution_time = 0         ; zip downloads of big folders stream for a while
```

### nginx

```nginx
client_max_body_size 16m;
fastcgi_read_timeout 3600;
fastcgi_buffering off;         # let zip downloads stream
```

## 2. Install

```bash
git clone <your repo> vault && cd vault
composer install --no-dev --optimize-autoloader
npm ci && npm run build
cp .env.example .env
php artisan key:generate
```

Edit `.env`:

```dotenv
APP_NAME=LaeDrive
APP_ENV=production
APP_DEBUG=false
APP_URL=https://vault.example.com
SESSION_SECURE_COOKIE=true
DB_CONNECTION=sqlite        # fine for a personal drive; MySQL/Postgres also work
```

Then:

```bash
touch database/database.sqlite
php artisan migrate --force
php artisan config:cache
php artisan route:cache
php artisan view:cache
```

Point the web root at `public/`. Make sure `storage/` and `bootstrap/cache/` are writable by the PHP user.

## 3. Storage

### Option A: Cloudflare R2 (or Backblaze B2)

1. Create a bucket and an API token with read/write access to it.
2. Set these in `.env`:

    ```dotenv
    DRIVE_DISK=s3
    AWS_ACCESS_KEY_ID=...
    AWS_SECRET_ACCESS_KEY=...
    AWS_DEFAULT_REGION=auto
    AWS_BUCKET=vault
    AWS_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
    AWS_USE_PATH_STYLE_ENDPOINT=true
    ```

Downloads and previews redirect to short-lived signed URLs, so file bytes don't pass through your server. Upload chunks are buffered on the server's local disk, so leave a few GB free.

### Option B: Local disk (home server)

Keep `DRIVE_DISK=drive`. Files go to `storage/app/drive`. To use another drive, symlink that folder there.

Expose the server with **Cloudflare Tunnel** (`cloudflared`). You get HTTPS with no open ports. Then set:

```dotenv
TRUSTED_PROXIES=*
```

## 4. Background processes

Thumbnails run after the response, so a queue worker is optional. The scheduler does need to run, for trash purge and upload cleanup.

```cron
* * * * * cd /path/to/vault && php artisan schedule:run >> /dev/null 2>&1
```

To use a queue worker as well, run `php artisan queue:work --tries=1` under Supervisor or systemd.

## 5. Hosting sites (Projects)

Published sites are user-uploaded JavaScript, so keep them off the app's origin. Browsers keep cookies per hostname, so give sites a different one:

```dotenv
APP_URL=https://example.com
DRIVE_SITES_HOST=www.example.com
```

Both names must point at the same web root and be covered by the TLS certificate (a normal certificate for `example.com` usually includes `www`). Requests to the sites hostname that aren't for a published site are redirected to the app, and requests for a site on the app hostname are redirected to the sites hostname.

With a wildcard certificate you can go further and serve each site on its own subdomain.

## 6. First login

1. Open `https://vault.example.com`.
2. Create your account. Registration closes on its own after that.
3. Go to **Settings → Two-factor authentication** and enable it.

If you lose your password, reset it on the server:

```bash
php artisan drive:user you@example.com
```

## 7. Backups

Back up **both** of these:

- The database: `database/database.sqlite`. Copy it with `sqlite3 database.sqlite ".backup backup.sqlite"` while the app is running.
- The files:
    - On R2 or B2, turn on bucket versioning, or replicate to a second bucket with `rclone sync`.
    - On a local disk, run a nightly `rclone sync storage/app/drive remote:vault-backup` (or restic or borg) to another machine or cloud.

## 8. Install on your phone

Open the site in Safari (iOS) or Chrome (Android) and choose **Add to Home Screen**. It then opens full-screen like an app.
