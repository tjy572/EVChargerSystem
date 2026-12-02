<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['charger_id', 'priority_level', 'effective_from', 'updated_at'])]
class ChargingPriority extends Model
{
    protected $table = 'charging_priority';

    public $timestamps = false;

    protected $primaryKey = 'priority_id';

    public function charger(): BelongsTo
    {
        return $this->belongsTo(Charger::class, 'charger_id', 'charger_id');
    }

    protected function casts(): array
    {
        return [
            'charger_id' => 'integer',
            'effective_from' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }
}
