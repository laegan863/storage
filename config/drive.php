<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Storage Disk
    |--------------------------------------------------------------------------
    |
    | The filesystem disk that holds uploaded files. Use "drive" (a private
    | local folder) in development and an S3-compatible disk such as
    | Cloudflare R2 or Backblaze B2 ("s3") in production.
    |
    */

    'disk' => env('DRIVE_DISK', 'drive'),

    /*
    |--------------------------------------------------------------------------
    | Uploads
    |--------------------------------------------------------------------------
    |
    | Files larger than one chunk are uploaded in pieces so they survive
    | flaky connections and stay below PHP's upload_max_filesize. Chunks
    | are always buffered on the local disk before being assembled.
    |
    */

    'chunk_size' => (int) env('DRIVE_CHUNK_SIZE', 5 * 1024 * 1024),

    'max_file_size' => (int) env('DRIVE_MAX_FILE_SIZE', 20 * 1024 * 1024 * 1024),

    'chunk_disk' => 'local',

    'stale_upload_hours' => 24,

    /*
    |--------------------------------------------------------------------------
    | Quota
    |--------------------------------------------------------------------------
    |
    | Default quota in bytes for users without their own storage_quota.
    | Null means unlimited.
    |
    */

    'default_quota' => env('DRIVE_QUOTA') ? (int) env('DRIVE_QUOTA') : null,

    /*
    |--------------------------------------------------------------------------
    | Trash & Accounts
    |--------------------------------------------------------------------------
    */

    'trash_days' => (int) env('DRIVE_TRASH_DAYS', 30),

    // The first account can always register; after that only when enabled.
    'allow_registration' => (bool) env('DRIVE_ALLOW_REGISTRATION', false),

    /*
    |--------------------------------------------------------------------------
    | Previews
    |--------------------------------------------------------------------------
    */

    'thumbnail_size' => 480,

    'thumbnail_max_source' => 40 * 1024 * 1024,

    'text_preview_max' => 2 * 1024 * 1024,

    /*
    |--------------------------------------------------------------------------
    | Reverse Proxy
    |--------------------------------------------------------------------------
    |
    | Comma-separated proxy IPs (or "*") to trust for HTTPS detection when
    | running behind Cloudflare Tunnel, Caddy, nginx and the like.
    |
    */

    'trusted_proxies' => env('TRUSTED_PROXIES'),

    /*
    |--------------------------------------------------------------------------
    | Hosted Sites (Projects)
    |--------------------------------------------------------------------------
    |
    | Users can publish a built static site from a folder in their drive.
    | Set "host" to a different hostname than the app (for example
    | www.example.com while the app runs on example.com): browsers keep
    | cookies per host, so a site's scripts can't act as a signed-in user.
    | Leave it empty in local development to serve from the same host.
    |
    */

    'sites' => [
        'host' => env('DRIVE_SITES_HOST'),
        'max_projects' => (int) env('DRIVE_MAX_PROJECTS', 5),
        'max_zip_files' => 5000,
        'max_zip_bytes' => 200 * 1024 * 1024,
    ],

];
