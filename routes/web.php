<?php

use App\Http\Controllers\Drive\DriveController;
use App\Http\Controllers\Drive\FileController;
use App\Http\Controllers\Drive\FolderController;
use App\Http\Controllers\Drive\NodeController;
use App\Http\Controllers\Drive\ShareController;
use App\Http\Controllers\Drive\UploadController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\PublicShareController;
use App\Http\Controllers\SettingsController;
use App\Providers\FortifyServiceProvider;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

Route::get('/', function (Request $request) {
    return $request->user()
        ? redirect()->route('drive.index')
        : Inertia::render('welcome', ['canRegister' => FortifyServiceProvider::registrationOpen()]);
})->name('home');

Route::middleware('auth')->group(function () {
    Route::prefix('drive')->name('drive.')->group(function () {
        Route::get('/', [DriveController::class, 'index'])->name('index');
        Route::get('/folders/{folder}', [DriveController::class, 'folder'])->name('folder');
        Route::get('/recent', [DriveController::class, 'recent'])->name('recent');
        Route::get('/starred', [DriveController::class, 'starred'])->name('starred');
        Route::get('/shared', [DriveController::class, 'shared'])->name('shared');
        Route::get('/search', [DriveController::class, 'search'])->name('search');
        Route::get('/trash', [DriveController::class, 'trash'])->name('trash');

        Route::post('/folders', [FolderController::class, 'store'])->name('folders.store');
        Route::post('/folders/tree', [FolderController::class, 'tree'])->name('folders.tree');
        Route::get('/browse', [FolderController::class, 'browse'])->name('folders.browse');

        Route::patch('/nodes/{node}', [NodeController::class, 'update'])->name('nodes.update');
        Route::post('/nodes/move', [NodeController::class, 'move'])->name('nodes.move');
        Route::post('/nodes/star', [NodeController::class, 'star'])->name('nodes.star');
        Route::post('/nodes/trash', [NodeController::class, 'trash'])->name('nodes.trash');
        Route::post('/trash/restore', [NodeController::class, 'restore'])->name('trash.restore');
        Route::post('/trash/delete', [NodeController::class, 'destroy'])->name('trash.delete');
        Route::delete('/trash', [NodeController::class, 'emptyTrash'])->name('trash.empty');

        Route::get('/nodes/{node}/share', [ShareController::class, 'show'])->name('share.show');
        Route::put('/nodes/{node}/share', [ShareController::class, 'update'])->name('share.update');
        Route::delete('/nodes/{node}/share', [ShareController::class, 'destroy'])->name('share.destroy');

        Route::middleware('throttle:uploads')->group(function () {
            Route::post('/uploads/simple', [UploadController::class, 'store'])->name('uploads.simple');
            Route::post('/uploads', [UploadController::class, 'create'])->name('uploads.create');
            Route::post('/uploads/{upload}/chunks/{index}', [UploadController::class, 'chunk'])
                ->whereNumber('index')->name('uploads.chunk');
            Route::post('/uploads/{upload}/complete', [UploadController::class, 'complete'])->name('uploads.complete');
            Route::delete('/uploads/{upload}', [UploadController::class, 'destroy'])->name('uploads.destroy');
        });

        Route::get('/files/{node}/view', [FileController::class, 'view'])->name('files.view');
        Route::get('/files/{node}/download', [FileController::class, 'download'])->name('files.download');
        Route::get('/files/{node}/thumbnail', [FileController::class, 'thumbnail'])->name('files.thumbnail');
        Route::get('/files/{node}/text', [FileController::class, 'text'])->name('files.text');
        Route::get('/zip', [FileController::class, 'zip'])->name('files.zip');
    });

    Route::get('/settings', [SettingsController::class, 'show'])->name('settings');

    Route::get('/projects', [ProjectController::class, 'index'])->name('projects.index');
    Route::post('/projects', [ProjectController::class, 'store'])->name('projects.store');
    Route::patch('/projects/{project}', [ProjectController::class, 'update'])->name('projects.update');
    Route::delete('/projects/{project}', [ProjectController::class, 'destroy'])->name('projects.destroy');
    Route::post('/projects/{project}/publish', [ProjectController::class, 'publish'])->name('projects.publish');
    Route::post('/projects/{project}/unpublish', [ProjectController::class, 'unpublish'])->name('projects.unpublish');
    Route::post('/projects/{project}/zip', [ProjectController::class, 'zip'])
        ->middleware('throttle:uploads')->name('projects.zip');
});

Route::prefix('s/{token}')->name('share.')->middleware('throttle:shares')->group(function () {
    Route::get('/', [PublicShareController::class, 'show'])->name('show');
    Route::get('/folders/{folder}', [PublicShareController::class, 'show'])->name('folder');
    Route::post('/unlock', [PublicShareController::class, 'unlock'])->name('unlock');
    Route::get('/files/{node}/view', [PublicShareController::class, 'view'])->name('view');
    Route::get('/files/{node}/text', [PublicShareController::class, 'text'])->name('text');
    Route::get('/files/{node}/thumbnail', [PublicShareController::class, 'thumbnail'])->name('thumbnail');
    Route::get('/files/{node}/download', [PublicShareController::class, 'download'])->name('download');
});
