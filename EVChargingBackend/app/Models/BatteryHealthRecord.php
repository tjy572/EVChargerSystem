<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['battery_id', 'state_of_health', 'cycle_count', 'temperature', 'fault_status', 'maintenance_status', 'recorded_at'])]
class BatteryHealthRecord extends Model
{
    public $timestamps = false;

    protected $table = 'battery_health_record';

    protected $primaryKey = 'health_record_id';

    public function battery(): BelongsTo
    {
        return $this->belongsTo(Battery::class, 'battery_id', 'battery_id');
    }

    protected function casts(): array
    {
        return [
            'health_record_id' => 'integer',
            'battery_id' => 'integer',
            'state_of_health' => 'float',
            'cycle_count' => 'integer',
            'temperature' => 'float',
            'recorded_at' => 'datetime',
        ];
    }
}
