<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['payment_id', 'transaction_id', 'amount', 'refund_amount', 'reason', 'refund_reason', 'remarks', 'status', 'refund_status', 'request_date', 'processed_date', 'stripe_refund_id', 'is_legacy_test'])]
class Refund extends Model
{
    protected $table = 'refund';

    protected $primaryKey = 'refund_id';

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'transaction_id', 'transaction_id');
    }

    public function getIdAttribute(): int
    {
        return (int) $this->attributes['refund_id'];
    }

    public function getPaymentIdAttribute(): int
    {
        return (int) $this->attributes['transaction_id'];
    }

    public function setPaymentIdAttribute(mixed $value): void
    {
        $this->attributes['transaction_id'] = $value;
    }

    public function getAmountAttribute(): string
    {
        return (string) $this->attributes['refund_amount'];
    }

    public function setAmountAttribute(mixed $value): void
    {
        $this->attributes['refund_amount'] = $value;
    }

    public function getReasonAttribute(): string
    {
        return (string) $this->attributes['refund_reason'];
    }

    public function setReasonAttribute(string $value): void
    {
        $this->attributes['refund_reason'] = $value;
    }

    public function getStatusAttribute(): string
    {
        if ((bool) ($this->attributes['is_legacy_test'] ?? false)) {
            return 'demo_refunded';
        }

        return match ($this->attributes['refund_status'] ?? '') {
            'approved' => 'processing',
            'refunded' => 'processed',
            default => (string) ($this->attributes['refund_status'] ?? 'pending'),
        };
    }

    public function setStatusAttribute(string $value): void
    {
        $this->attributes['is_legacy_test'] = $value === 'demo_refunded';
        $this->attributes['request_date'] ??= now();
        if (in_array($value, ['processed', 'demo_refunded'], true)) {
            $this->attributes['processed_date'] ??= now();
        }
        $this->attributes['refund_status'] = match ($value) {
            'processing' => 'approved',
            'processed', 'demo_refunded' => 'refunded',
            default => $value,
        };
    }

    protected function casts(): array
    {
        return [
            'payment_id' => 'integer',
            'transaction_id' => 'integer',
            'refund_id' => 'integer',
            'refund_amount' => 'decimal:2',
            'is_legacy_test' => 'boolean',
            'request_date' => 'datetime',
            'processed_date' => 'datetime',
        ];
    }
}
