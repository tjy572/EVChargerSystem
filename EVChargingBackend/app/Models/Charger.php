<?php

namespace App\Models;

use Database\Factories\ChargerFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['station_id', 'code', 'charger_name', 'charger_type', 'connector_type', 'max_power_kw', 'status', 'is_active'])]
class Charger extends Model
{
    protected $table = 'charger';

    protected $primaryKey = 'charger_id';

    /** @use HasFactory<ChargerFactory> */
    use HasFactory;

    public function station(): BelongsTo
    {
        return $this->belongsTo(Station::class, 'station_id', 'station_id');
    }

    public function chargingSessions(): HasMany
    {
        return $this->hasMany(ChargingSession::class, 'charger_id', 'charger_id');
    }

    public function powerUsage(): HasMany
    {
        return $this->hasMany(PowerUsage::class, 'charger_id', 'charger_id');
    }

    public function chargingPriorities(): HasMany
    {
        return $this->hasMany(ChargingPriority::class, 'charger_id', 'charger_id');
    }

    public function currentPriority(): HasOne
    {
        return $this->hasOne(ChargingPriority::class, 'charger_id', 'charger_id')->latestOfMany('effective_from');
    }

    public function latestPowerUsage(): HasOne
    {
        return $this->hasOne(PowerUsage::class, 'charger_id', 'charger_id')->latestOfMany('recorded_at');
    }

    public function getIdAttribute(): int
    {
        return (int) $this->attributes['charger_id'];
    }

    public function getCodeAttribute(): string
    {
        return (string) $this->attributes['charger_name'];
    }

    public function setCodeAttribute(string $value): void
    {
        $this->attributes['charger_name'] = $value;
    }

    /**
     * Get the model's attribute casts.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'station_id' => 'integer',
            'charger_id' => 'integer',
            'max_power_kw' => 'float',
            'is_active' => 'boolean',
        ];
    }
}
