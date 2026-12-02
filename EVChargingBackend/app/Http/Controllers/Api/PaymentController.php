<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PaymentResource;
use App\Models\ChargingSession;
use App\Models\Payment;
use App\Models\Refund;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PaymentController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(in_array($user->role, ['operator', 'super_admin'], true), 403);

        $payments = Payment::query()
            ->with(['chargingSession.charger.station'])
            ->whereHas('chargingSession.charger.station', function (Builder $stationQuery) use ($user): void {
                if ($user->role === 'operator') {
                    $stationQuery->where('operator_id', $user->id);
                }
            })
            ->latest()
            ->paginate(50);

        return PaymentResource::collection($payments);
    }

    public function store(Request $request, ChargingSession $session): JsonResponse
    {
        Gate::authorize('update', $session->charger->station);
        abort_if(! config('services.stripe.secret'), 503, 'Add your Stripe test secret to the backend .env file first.');
        abort_if(! config('services.stripe.success_url') || ! config('services.stripe.cancel_url'), 503, 'Configure the Stripe return URLs in the backend .env file first.');

        $validated = $request->validate([
            'app_return_url' => ['required', 'string', 'max:2048'],
        ]);
        $returnScheme = strtolower((string) parse_url($validated['app_return_url'], PHP_URL_SCHEME));
        abort_unless(in_array($returnScheme, ['evchargingapp', 'exp'], true), 422, 'The app return link is invalid.');
        $appReturnUrl = $validated['app_return_url'];

        $payment = DB::transaction(function () use ($session): Payment {
            $lockedSession = ChargingSession::query()
                ->with('charger.station')
                ->lockForUpdate()
                ->findOrFail($session->id);

            if ($lockedSession->status !== 'completed' || $lockedSession->ended_at === null) {
                throw ValidationException::withMessages(['session' => ['Only completed charging sessions can be checked out.']]);
            }

            $existing = Payment::query()->where('charging_session_id', $lockedSession->id)->lockForUpdate()->first();
            if ($existing && $existing->status === 'paid') {
                throw ValidationException::withMessages(['session' => ['This session is already paid.']]);
            }

            $energyKwh = (float) $lockedSession->energy_kwh;
            $ratePerKwh = (float) $lockedSession->charger->station->tariff_per_kwh;
            $amount = round($energyKwh * $ratePerKwh, 2);
            if ($energyKwh <= 0 || $amount <= 0) {
                throw ValidationException::withMessages(['session' => ['No payment is due when no energy was delivered.']]);
            }

            $attributes = [
                'reference' => $existing?->reference ?? 'PAY-'.Str::upper(Str::random(12)),
                'amount' => $amount,
                'rate_per_kwh' => $ratePerKwh,
                'currency' => 'MYR',
                'payment_method' => 'stripe_checkout',
                'status' => 'pending',
            ];

            if ($existing) {
                if ($existing->status === 'pending' && $existing->stripe_checkout_session_id) {
                    return $existing->load('chargingSession.charger.station');
                }
                $existing->update($attributes);
                return $existing->refresh()->load('chargingSession.charger.station');
            }

            return Payment::query()->create([
                'charging_session_id' => $lockedSession->id,
                ...$attributes,
            ])->load('chargingSession.charger.station');
        });

        if ($payment->stripe_checkout_session_id) {
            $previousCheckout = Http::withBasicAuth(config('services.stripe.secret'), '')
                ->get('https://api.stripe.com/v1/checkout/sessions/'.urlencode($payment->stripe_checkout_session_id));

            if (! $previousCheckout->successful()) {
                return response()->json(['message' => 'Could not check the existing Stripe checkout. Refresh and try again.'], 502);
            }
            if ($previousCheckout->json('payment_status') === 'paid') {
                $payment->update(['status' => 'paid', 'stripe_payment_intent_id' => $previousCheckout->json('payment_intent')]);
                return response()->json(['message' => 'This session is already paid.'], 409);
            }
            if ($previousCheckout->json('status') === 'open') {
                return response()->json([
                    'data' => PaymentResource::make($payment->load('chargingSession.charger.station')),
                    'checkout_url' => $previousCheckout->json('url'),
                ]);
            }

            $payment->update([
                'status' => 'pending',
                'payment_method' => 'stripe_checkout',
                'stripe_checkout_session_id' => null,
            ]);
        }

        $successBase = config('services.stripe.success_url');
        $cancelBase = config('services.stripe.cancel_url');
        $successUrl = $successBase.(str_contains($successBase, '?') ? '&' : '?').http_build_query([
            'status' => 'success',
            'payment' => $payment->id,
            'app_return_url' => $appReturnUrl,
        ], '', '&', PHP_QUERY_RFC3986).'&session_id={CHECKOUT_SESSION_ID}';
        $cancelUrl = $cancelBase.(str_contains($cancelBase, '?') ? '&' : '?').http_build_query([
            'status' => 'cancelled',
            'payment' => $payment->id,
            'app_return_url' => $appReturnUrl,
        ], '', '&', PHP_QUERY_RFC3986);

        $baseFields = [
            'mode' => 'payment',
            'currency' => 'myr',
            'success_url' => $successUrl,
            'cancel_url' => $cancelUrl,
            'client_reference_id' => (string) $payment->id,
            'line_items[0][price_data][currency]' => 'myr',
            'line_items[0][price_data][unit_amount]' => (string) round((float) $payment->amount * 100),
            'line_items[0][price_data][product_data][name]' => 'EV charging session '.$payment->reference,
            'line_items[0][price_data][product_data][description]' => number_format((float) $payment->rate_per_kwh, 2).' MYR/kWh · '.number_format((float) $payment->chargingSession->energy_kwh, 2).' kWh',
            'line_items[0][quantity]' => '1',
            'metadata[payment_id]' => (string) $payment->id,
        ];

        $response = Http::asForm()->withBasicAuth(config('services.stripe.secret'), '')
            ->post('https://api.stripe.com/v1/checkout/sessions', $baseFields);

        if (! $response->successful() || ! $response->json('id') || ! $response->json('url')) {
            report(new \RuntimeException('Stripe test checkout could not be created: '.($response->json('error.message') ?? $response->status())));
            return response()->json(['message' => 'Stripe could not start checkout. Check the backend Stripe test settings and try again.'], 502);
        }

        $payment->update(['stripe_checkout_session_id' => $response->json('id')]);

        return response()->json([
            'data' => PaymentResource::make($payment->load('chargingSession.charger.station')),
            'checkout_url' => $response->json('url'),
        ], 201);
    }

    public function status(Request $request, Payment $payment): JsonResponse
    {
        Gate::authorize('update', $payment->chargingSession->charger->station);

        if ($payment->status === 'pending' && $payment->stripe_checkout_session_id && config('services.stripe.secret')) {
            $response = Http::withBasicAuth(config('services.stripe.secret'), '')
                ->get('https://api.stripe.com/v1/checkout/sessions/'.urlencode($payment->stripe_checkout_session_id));

            if ($response->successful() && $response->json('payment_status') === 'paid') {
                $payment->update([
                    'status' => 'paid',
                    'stripe_payment_intent_id' => $response->json('payment_intent'),
                ]);
            } elseif ($response->successful() && $response->json('status') === 'expired') {
                $payment->update(['status' => 'failed']);
            }
        }

        return response()->json(['data' => PaymentResource::make($payment->fresh()->load('chargingSession.charger.station'))]);
    }

    public function webhook(Request $request): JsonResponse
    {
        $secret = config('services.stripe.webhook_secret');
        $signature = $request->header('Stripe-Signature', '');
        $timestamp = null;
        $signatures = [];
        foreach (explode(',', $signature) as $part) {
            [$key, $value] = array_pad(explode('=', trim($part), 2), 2, null);
            if ($key === 't') $timestamp = $value;
            if ($key === 'v1' && $value) $signatures[] = $value;
        }

        abort_unless($secret && $timestamp && abs(time() - (int) $timestamp) <= 300, 400, 'Invalid Stripe signature.');
        $expected = hash_hmac('sha256', $timestamp.'.'.$request->getContent(), $secret);
        abort_unless(collect($signatures)->contains(fn (string $value) => hash_equals($expected, $value)), 400, 'Invalid Stripe signature.');

        $event = $request->json()->all();
        $type = $event['type'] ?? '';
        $object = $event['data']['object'] ?? [];
        if (in_array($type, ['checkout.session.completed', 'checkout.session.async_payment_succeeded'], true)
            && ($object['payment_status'] ?? null) === 'paid') {
            $payment = Payment::query()->where('stripe_checkout_session_id', $object['id'] ?? null)->first();
            $payment?->update([
                'status' => 'paid',
                'stripe_payment_intent_id' => $object['payment_intent'] ?? null,
            ]);
        } elseif (in_array($type, ['checkout.session.expired', 'checkout.session.async_payment_failed'], true)) {
            Payment::query()->where('stripe_checkout_session_id', $object['id'] ?? null)
                ->where('payment_status', 'pending')->update(['payment_status' => 'failed']);
        } elseif ($type === 'refund.updated') {
            $refund = Refund::query()->where('stripe_refund_id', $object['id'] ?? null)
                ->orWhere('refund_id', $object['metadata']['refund_record_id'] ?? 0)->first();
            if ($refund) {
                $refund->update([
                    'stripe_refund_id' => $object['id'] ?? $refund->stripe_refund_id,
                    'status' => match ($object['status'] ?? null) {
                        'succeeded' => 'processed',
                        'failed', 'canceled' => 'failed',
                        default => 'processing',
                    },
                ]);
                if ($refund->status === 'processed') {
                    $refund->payment?->update(['status' => 'refunded']);
                }
            }
        }

        return response()->json(['received' => true]);
    }
}
