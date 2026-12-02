<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\RefundResource;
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
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class RefundController extends Controller
{
    private const REASONS = ['duplicate', 'session_issue', 'overcharged', 'other'];

    public function index(Request $request): AnonymousResourceCollection
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(in_array($user->role, ['operator', 'super_admin'], true), 403);

        $refunds = Refund::query()
            ->with(['payment.chargingSession.charger.station'])
            ->whereHas('payment.chargingSession.charger.station', function (Builder $stationQuery) use ($user): void {
                if ($user->role === 'operator') {
                    $stationQuery->where('operator_id', $user->id);
                }
            })
            ->latest()
            ->paginate(50);

        return RefundResource::collection($refunds);
    }

    public function store(Request $request, Payment $payment): JsonResponse
    {
        Gate::authorize('update', $payment->chargingSession->charger->station);

        $validated = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0'],
            'reason' => ['required', Rule::in(self::REASONS)],
            'remarks' => ['nullable', 'string', 'max:1000'],
        ]);

        $refund = DB::transaction(function () use ($payment, $validated): Refund {
            $lockedPayment = Payment::query()
                ->with('chargingSession.charger.station')
                ->lockForUpdate()
                ->findOrFail($payment->id);

            if ($lockedPayment->status !== 'paid' || ! $lockedPayment->stripe_payment_intent_id) {
                throw ValidationException::withMessages([
                    'payment' => ['Only payments completed in the Stripe sandbox can be refunded.'],
                ]);
            }

            if (Refund::query()->where('transaction_id', $lockedPayment->id)->exists()) {
                throw ValidationException::withMessages([
                    'payment' => ['A refund request already exists for this payment.'],
                ]);
            }

            if ((float) $validated['amount'] > (float) $lockedPayment->amount) {
                throw ValidationException::withMessages([
                    'amount' => ['The refund amount cannot exceed the original payment.'],
                ]);
            }

            return Refund::query()->create([
                'payment_id' => $lockedPayment->id,
                'amount' => $validated['amount'],
                'reason' => $validated['reason'],
                'remarks' => $validated['remarks'] ?? null,
                'status' => 'pending',
            ])->load('payment.chargingSession.charger.station');
        });

        return RefundResource::make($refund)->response()->setStatusCode(201);
    }

    public function complete(Refund $refund): RefundResource
    {
        $refund->load('payment.chargingSession.charger.station');
        Gate::authorize('update', $refund->payment->chargingSession->charger->station);
        if (! in_array($refund->status, ['pending', 'processing'], true) || ! $refund->payment?->stripe_payment_intent_id || ! config('services.stripe.secret')) {
            throw ValidationException::withMessages(['refund' => ['This refund is not ready to be processed by the payment provider.']]);
        }

        if ($refund->status === 'processing' && $refund->stripe_refund_id) {
            return RefundResource::make($refund);
        }

        $reserved = DB::transaction(function () use ($refund): Refund {
            $lockedRefund = Refund::query()->lockForUpdate()->findOrFail($refund->id);
            if (! in_array($lockedRefund->status, ['pending', 'processing'], true) || $lockedRefund->stripe_refund_id) {
                throw ValidationException::withMessages(['refund' => ['This refund is already being processed.']]);
            }
            $lockedRefund->update(['status' => 'processing']);
            return $lockedRefund;
        });

        try {
            $response = Http::asForm()->withBasicAuth(config('services.stripe.secret'), '')
                ->withHeaders(['Idempotency-Key' => 'refund-record-'.$reserved->id])
                ->post('https://api.stripe.com/v1/refunds', [
                    'payment_intent' => $reserved->payment()->value('stripe_payment_intent_id'),
                    'amount' => (string) round((float) $reserved->amount * 100),
                    'metadata[refund_record_id]' => (string) $reserved->id,
                ]);
        } catch (\Throwable $exception) {
            $reserved->update(['status' => 'pending']);
            report(new \RuntimeException('Stripe test refund request failed: '.$exception->getMessage(), previous: $exception));
            throw ValidationException::withMessages(['refund' => ['Could not connect to Stripe. Check the backend connection and try Process Refund again.']]);
        }

        if (! $response->successful() || ! $response->json('id')) {
            $reserved->update(['status' => 'pending']);
            report(new \RuntimeException('Stripe test refund could not be created: '.($response->json('error.message') ?? $response->status())));
            throw ValidationException::withMessages(['refund' => ['Stripe could not process this refund. Check the backend Stripe test settings.']]);
        }

        $completed = DB::transaction(function () use ($reserved, $response): Refund {
            $lockedRefund = Refund::query()->lockForUpdate()->findOrFail($reserved->id);
            $lockedRefund->update([
                'stripe_refund_id' => $response->json('id'),
                'status' => $response->json('status') === 'succeeded' ? 'processed' : 'processing',
            ]);
            if ($lockedRefund->status === 'processed') {
                $lockedRefund->payment?->update(['status' => 'refunded']);
            }

            return $lockedRefund->load('payment.chargingSession.charger.station');
        });

        return RefundResource::make($completed);
    }

    public function status(Request $request, Refund $refund): RefundResource
    {
        $refund->load('payment.chargingSession.charger.station');
        Gate::authorize('update', $refund->payment->chargingSession->charger->station);

        if (! $refund->stripe_refund_id || ! config('services.stripe.secret')) {
            return RefundResource::make($refund);
        }

        try {
            $response = Http::withBasicAuth(config('services.stripe.secret'), '')
                ->get('https://api.stripe.com/v1/refunds/'.urlencode($refund->stripe_refund_id));
        } catch (\Throwable $exception) {
            report(new \RuntimeException('Stripe refund status could not be checked: '.$exception->getMessage(), previous: $exception));
            throw ValidationException::withMessages(['refund' => ['Could not check the refund with Stripe. Try again shortly.']]);
        }

        if (! $response->successful()) {
            report(new \RuntimeException('Stripe refund status request failed: '.($response->json('error.message') ?? $response->status())));
            throw ValidationException::withMessages(['refund' => ['Could not check the refund with Stripe. Try again shortly.']]);
        }

        $providerStatus = $response->json('status');
        $localStatus = match ($providerStatus) {
            'succeeded' => 'processed',
            'failed', 'canceled' => 'failed',
            default => 'processing',
        };

        $refund->update(['status' => $localStatus]);
        if ($localStatus === 'processed') {
            $refund->payment?->update(['status' => 'refunded']);
        }

        return RefundResource::make($refund->fresh()->load('payment.chargingSession.charger.station'));
    }
}
