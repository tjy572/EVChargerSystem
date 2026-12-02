<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['station_id', 'battery_name', 'capacity_kwh', 'state_of_charge', 'operating_mode', 'temperature', 'connection_status'])]
class Battery extends Model
{
    protected $table = 'battery';

    protected $primaryKey = 'battery_id';

    public function station(): BelongsTo
    {
        return $this->belongsTo(Station::class, 'station_id', 'station_id');
    }

    public function energyUsage(): HasMany
    {
        return $this->hasMany(BatteryEnergyUsage::class, 'battery_id', 'battery_id');
    }

    public function latestEnergyUsage(): HasOne
    {
        return $this->hasOne(BatteryEnergyUsage::class, 'battery_id', 'battery_id')->latestOfMany('recorded_at');
    }

    public function healthRecords(): HasMany
    {
        return $this->hasMany(BatteryHealthRecord::class, 'battery_id', 'battery_id');
    }

    public function latestHealthRecord(): HasOne
    {
        return $this->hasOne(BatteryHealthRecord::class, 'battery_id', 'battery_id')->latestOfMany('recorded_at');
    }

    public function controlLogs(): HasMany
    {
        return $this->hasMany(BatteryControlLog::class, 'battery_id', 'battery_id');
    }

    protected function casts(): array
    {
        return [
            'battery_id' => 'integer',
            'station_id' => 'integer',
            'capacity_kwh' => 'float',
            'state_of_charge' => 'float',
            'temperature' => 'float',
        ];
    }
}
