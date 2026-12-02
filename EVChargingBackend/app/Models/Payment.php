<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Facades\DB;

#[Fillable(['charging_session_id', 'payment_method_id', 'reference', 'amount', 'rate_per_kwh', 'currency', 'payment_method', 'status', 'payment_status', 'payment_date', 'gateway_reference', 'stripe_checkout_session_id', 'stripe_payment_intent_id'])]
class Payment extends Model
{
    protected $table = 'payment_transaction';

    protected $primaryKey = 'transaction_id';

    public function chargingSession(): BelongsTo
    {
        return $this->belongsTo(ChargingSession::class, 'charging_session_id', 'charging_session_id');
    }

    public function paymentMethod(): BelongsTo
    {
        return $this->belongsTo(PaymentMethod::class, 'payment_method_id', 'payment_method_id');
    }

    public function refund(): HasOne
    {
        return $this->hasOne(Refund::class, 'transaction_id', 'transaction_id');
    }

    public function getIdAttribute(): int
    {
        return (int) $this->attributes['transaction_id'];
    }

    public function getStatusAttribute(): string
    {
        if (! empty($this->attributes['legacy_status'])) {
            return $this->attributes['legacy_status'];
        }

        return match ($this->attributes['payment_status'] ?? '') {
            'successful', 'refunded' => 'paid',
            default => (string) ($this->attributes['payment_status'] ?? 'pending'),
        };
    }

    public function setStatusAttribute(string $value): void
    {
        $this->attributes['legacy_status'] = $value === 'demo_paid' ? 'demo_paid' : null;
        $this->attributes['payment_date'] ??= now();
        $this->attributes['payment_status'] = match ($value) {
            'paid', 'demo_paid' => 'successful',
            default => $value,
        };
    }

    public function setPaymentMethodAttribute(string $value): void
    {
        $this->attributes['payment_method'] = $value;
        $methodName = match (strtolower($value)) {
            'fpx' => 'FPX',
            'card', 'credit_card' => 'Credit Card',
            'wallet', 'e_wallet' => 'E-Wallet',
            'qr', 'qr_payment' => 'QR Payment',
            'stripe_checkout' => 'Stripe Checkout',
            default => ucfirst(str_replace('_', ' ', $value)),
        };
        $methodId = DB::table('payment_method')->where('method_name', $methodName)->value('payment_method_id');
        if ($methodId !== null) {
            $this->attributes['payment_method_id'] = $methodId;
        }
    }

    protected function casts(): array
    {
        return [
            'charging_session_id' => 'integer',
            'transaction_id' => 'integer',
            'payment_method_id' => 'integer',
            'amount' => 'decimal:2',
            'rate_per_kwh' => 'decimal:4',
            'payment_date' => 'datetime',
        ];
    }
}
