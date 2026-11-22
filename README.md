# LaeDrive

LaeDrive, by Laegan, is a private, self-hosted file store for your projects and files. It's built with Laravel 13, Inertia 3 and React 19.

## Features

- **Folders and files:** grid and list views, breadcrumbs, sorting, multi-select (click, Ctrl/⌘-click, Shift-click), a right-click menu, and drag-and-drop to move items into folders.
- **Project-friendly uploads:**
    - Drop or pick whole folders and their structure is kept.
    - Ignored folders (`node_modules`, `vendor`, `.git`, …) are offered for skipping, and you can edit the list in Settings.
    - Uploading into an existing folder merges with it.
- **Resumable chunked uploads:** files above 5 MB go up in chunks. Each chunk is retried automatically, and re-uploading the same file resumes where it stopped.
- **Previews:** images (with thumbnails), video and audio (with seeking), PDFs, and code or text with syntax highlighting. Use ←/→ to step through files.
- **Zip download:** any folder or selection downloads as a zip that's streamed, so it starts straight away.
- **Starred, Recent, Search** (with type filters) and **Trash** (restore, delete forever, auto-purge after 30 days).
- **Projects (free site hosting):** publish a built React, Vue or plain HTML site from a folder or a zip and get a public link (`/sites/your-name/`). Re-uploading replaces files, root-relative links in HTML and CSS are fixed automatically, and single-page-app routing works.
- **Share links:** public read-only links with optional password, expiry and a no-download option.
- **Security:**
    - Single-owner sign-up, with registration closing once the first account exists.
    - Two-factor authentication (TOTP plus recovery codes) and login rate limiting.
    - Every file request checks permissions, and other users' files return 404.
    - Uploaded HTML and SVG never run as script on the app's origin.
- **Installable as an app (PWA)** on your phone or desktop, with light and dark themes.

## Local development (Windows / XAMPP)

```bash
composer install
npm install
php artisan migrate
composer dev
```

Open http://localhost:8000. You'll be sent to the login page, where you choose **Create your account**. After that, registration closes.

`composer dev` runs the web server, the queue worker and Vite together. Thumbnails are generated after the response is sent, so they also work without a queue worker.

Uploaded files are stored in `storage/app/drive` and in-progress chunks in `storage/app/private/chunks`. Neither is public.

### Useful commands

```bash
php artisan test
```

```bash
php artisan drive:user you@example.com
```

`drive:user` creates a user or resets a forgotten password.

```bash
php artisan drive:purge-trash
```

`drive:purge-trash` permanently deletes items that have been in the trash too long. The scheduler runs it daily.

```bash
php artisan drive:prune-uploads
```

`drive:prune-uploads` removes chunks of abandoned uploads. The scheduler runs it hourly.

## Configuration

All settings are in `config/drive.php`, with env overrides listed in `.env.example`:

| Env                        | Default   | Meaning                                                                                                      |
| -------------------------- | --------- | ------------------------------------------------------------------------------------------------------------ |
| `DRIVE_DISK`               | `drive`   | `drive` = local private folder, `s3` = any S3-compatible bucket (R2, B2, S3)                                 |
| `DRIVE_QUOTA`              | unlimited | Storage quota in bytes                                                                                       |
| `DRIVE_MAX_FILE_SIZE`      | 20 GB     | Largest single file                                                                                          |
| `DRIVE_CHUNK_SIZE`         | 5 MB      | Must stay below PHP's `upload_max_filesize`                                                                  |
| `DRIVE_TRASH_DAYS`         | 30        | Days before trash is purged                                                                                  |
| `DRIVE_ALLOW_REGISTRATION` | false     | Allow accounts after the first                                                                               |
| `DRIVE_SITES_HOST`         | —         | Serve published sites from this hostname (for example `www.example.com` while the app runs on `example.com`) |
| `DRIVE_MAX_PROJECTS`       | 5         | Sites each user can host                                                                                     |
| `TRUSTED_PROXIES`          | —         | Set when behind Cloudflare, nginx or Caddy so HTTPS is detected                                              |

See [DEPLOY.md](DEPLOY.md) for putting it online.
