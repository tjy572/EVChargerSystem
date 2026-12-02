<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return view('welcome');
});

Route::get('/payment/return', function (\Illuminate\Http\Request $request) {
    $status = $request->query('status') === 'success' ? 'success' : 'cancelled';
    $appReturnUrl = (string) $request->query('app_return_url', 'evchargingapp://payments');
    $returnScheme = strtolower((string) parse_url($appReturnUrl, PHP_URL_SCHEME));
    if (! in_array($returnScheme, ['evchargingapp', 'exp'], true)) {
        $appReturnUrl = 'evchargingapp://payments';
    }

    $returnParams = ['checkout' => $status];
    if ($request->filled('payment')) {
        $returnParams['payment'] = (string) $request->query('payment');
    }
    if ($request->filled('session_id')) {
        $returnParams['session_id'] = (string) $request->query('session_id');
    }
    $deepLink = $appReturnUrl.(str_contains($appReturnUrl, '?') ? '&' : '?').http_build_query($returnParams, '', '&', PHP_QUERY_RFC3986);
    $safeLink = htmlspecialchars($deepLink, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $scriptLink = json_encode($deepLink, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);

    return response("<!doctype html><html><head><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>EV Charge</title></head><body style=\"font-family:Arial,sans-serif;padding:32px;text-align:center\"><h2>Returning to EV Charge</h2><p>If the app does not open automatically, tap below.</p><a href=\"{$safeLink}\">Open EV Charge</a><script>window.location.assign({$scriptLink});</script></body></html>");
});
