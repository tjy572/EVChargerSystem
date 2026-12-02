<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BatteryStorageController;
use App\Http\Controllers\Api\ChargerController;
use App\Http\Controllers\Api\ChargingSessionController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DlmController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\RefundController;
use App\Http\Controllers\Api\StationController;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:10,1');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:api-login');
Route::post('/stripe/webhook', [PaymentController::class, 'webhook']);

Route::middleware('auth:sanctum')->group(function (): void {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'user']);
    Route::get('/dashboard/summary', [DashboardController::class, 'summary']);
    Route::get('/stations/{station}/batteries', [BatteryStorageController::class, 'index']);
    Route::post('/stations/{station}/batteries', [BatteryStorageController::class, 'store']);
    Route::patch('/batteries/{battery}', [BatteryStorageController::class, 'update']);
    Route::post('/batteries/{battery}/control', [BatteryStorageController::class, 'control']);
    Route::patch('/batteries/{battery}/connection', [BatteryStorageController::class, 'updateConnection']);
    Route::get('/batteries/{battery}/energy-usage', [BatteryStorageController::class, 'energyIndex']);
    Route::post('/batteries/{battery}/energy-usage', [BatteryStorageController::class, 'energyStore']);
    Route::get('/batteries/{battery}/health-records', [BatteryStorageController::class, 'healthIndex']);
    Route::post('/batteries/{battery}/health-records', [BatteryStorageController::class, 'healthStore']);
    Route::get('/stations/{station}/battery-report', [BatteryStorageController::class, 'report']);
    Route::get('/stations/{station}/power-usage', [DlmController::class, 'powerUsage']);
    Route::get('/stations/{station}/load-alerts', [DlmController::class, 'alerts']);
    Route::get('/stations/{station}/energy-report', [DlmController::class, 'energyReport']);
    Route::post('/chargers/{charger}/power-usage', [DlmController::class, 'storePowerUsage']);
    Route::patch('/load-alerts/{alert}/acknowledge', [DlmController::class, 'acknowledgeAlert']);
    Route::patch('/load-alerts/{alert}/dismiss', [DlmController::class, 'dismissAlert']);
    Route::get('/charging-sessions', [ChargingSessionController::class, 'index']);
    Route::post('/chargers/{charger}/charging-sessions', [ChargingSessionController::class, 'store']);
    Route::post('/charging-sessions/{session}/end', [ChargingSessionController::class, 'end']);
    Route::get('/payments', [PaymentController::class, 'index']);
    Route::post('/charging-sessions/{session}/payments', [PaymentController::class, 'store']);
    Route::get('/payments/{payment}/status', [PaymentController::class, 'status']);
    Route::get('/refunds', [RefundController::class, 'index']);
    Route::get('/refunds/{refund}/status', [RefundController::class, 'status']);
    Route::post('/payments/{payment}/refunds', [RefundController::class, 'store']);
    Route::post('/refunds/{refund}/complete', [RefundController::class, 'complete']);
    Route::apiResource('stations', StationController::class);
    Route::get('/stations/{station}/chargers', [ChargerController::class, 'index']);
    Route::post('/stations/{station}/chargers', [ChargerController::class, 'store']);
    Route::get('/chargers/{charger}', [ChargerController::class, 'show']);
    Route::put('/chargers/{charger}', [ChargerController::class, 'update']);
    Route::patch('/chargers/{charger}', [ChargerController::class, 'update']);
    Route::delete('/chargers/{charger}', [ChargerController::class, 'destroy']);
});
