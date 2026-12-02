<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['charger_id', 'power_kw', 'energy_kwh', 'recorded_at'])]
class PowerUsage extends Model
{
    protected $table = 'power_usage';

    public $timestamps = false;

    protected $primaryKey = 'power_usage_id';

    public function charger(): BelongsTo
    {
        return $this->belongsTo(Charger::class, 'charger_id', 'charger_id');
    }

    protected function casts(): array
    {
        return [
            'charger_id' => 'integer',
            'power_kw' => 'float',
            'energy_kwh' => 'float',
            'recorded_at' => 'datetime',
        ];
    }
}
