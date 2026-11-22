<?php

use App\Http\Controllers\SiteController;
use Illuminate\Support\Facades\Route;

// Published sites: anonymous, with no session or cookies, under the "sites" middleware group.
Route::get('/sites/{slug}/{path?}', SiteController::class)
    ->where('slug', '[a-z0-9-]+')
    ->where('path', '.*')
    ->name('sites.show');
