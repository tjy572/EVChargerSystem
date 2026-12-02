<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['battery_id', 'charged_energy_kwh', 'discharged_energy_kwh', 'stored_energy_kwh', 'recorded_at'])]
class BatteryEnergyUsage extends Model
{
    public $timestamps = false;

    protected $table = 'battery_energy_usage';

    protected $primaryKey = 'usage_id';

    public function battery(): BelongsTo
    {
        return $this->belongsTo(Battery::class, 'battery_id', 'battery_id');
    }

    protected function casts(): array
    {
        return [
            'usage_id' => 'integer',
            'battery_id' => 'integer',
            'charged_energy_kwh' => 'float',
            'discharged_energy_kwh' => 'float',
            'stored_energy_kwh' => 'float',
            'recorded_at' => 'datetime',
        ];
    }
}
