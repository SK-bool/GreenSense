<?php

use App\Http\Controllers\DashboardController;
use App\Http\Controllers\LoginController;
use App\Services\DemoData;
use Illuminate\Support\Facades\Route;

Route::middleware(DemoData::class)->group(function () {
    Route::get('/', [DashboardController::class, 'index'])->name('dashboard');
    Route::get('/historie', [DashboardController::class, 'history'])->name('history');
});

Route::middleware('guest')->group(function () {
    Route::view('/login', 'login')->name('login');
    Route::post('/login', [LoginController::class, 'store'])->middleware('throttle:5,1');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [LoginController::class, 'destroy'])->name('logout');
    Route::delete('/metingen/{meting}', [DashboardController::class, 'destroy'])->name('metingen.destroy');
});
