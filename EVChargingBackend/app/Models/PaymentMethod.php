<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['method_name', 'provider_name', 'is_active'])]
class PaymentMethod extends Model
{
    protected $table = 'payment_method';

    protected $primaryKey = 'payment_method_id';

    public function transactions(): HasMany
    {
        return $this->hasMany(Payment::class, 'payment_method_id', 'payment_method_id');
    }

    protected function casts(): array
    {
        return [
            'payment_method_id' => 'integer',
            'is_active' => 'boolean',
        ];
    }
}
