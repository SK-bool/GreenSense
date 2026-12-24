<?php

use App\Http\Controllers\DashboardController;
use App\Services\DemoData;
use Illuminate\Support\Facades\Route;

// Alleen lezen, dus zonder login.
Route::middleware(['throttle:120,1', DemoData::class])->group(function () {
    Route::get('/status', [DashboardController::class, 'status'])->name('api.status');
    Route::get('/series', [DashboardController::class, 'series'])->name('api.series');
});
