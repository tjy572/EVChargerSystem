<?php

namespace App\Models;

use Database\Factories\StationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['operator_id', 'name', 'station_name', 'location', 'address', 'station_type', 'max_capacity_kw', 'is_active', 'charger_count', 'site_power_limit_kw', 'tariff_per_kwh', 'status'])]
class Station extends Model
{
    protected $table = 'charging_station';

    protected $primaryKey = 'station_id';

    /** @use HasFactory<StationFactory> */
    use HasFactory;

    public function operator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'operator_id', 'user_id');
    }

    public function chargers(): HasMany
    {
        return $this->hasMany(Charger::class, 'station_id', 'station_id');
    }

    public function loadAlerts(): HasMany
    {
        return $this->hasMany(LoadAlert::class, 'station_id', 'station_id');
    }

    public function batteries(): HasMany
    {
        return $this->hasMany(Battery::class, 'station_id', 'station_id');
    }

    public function getIdAttribute(): int
    {
        return (int) $this->attributes['station_id'];
    }

    public function getNameAttribute(): string
    {
        return (string) $this->attributes['station_name'];
    }

    public function setNameAttribute(string $value): void
    {
        $this->attributes['station_name'] = $value;
    }

    /**
     * Get the model's attribute casts.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'operator_id' => 'integer',
            'station_id' => 'integer',
            'charger_count' => 'integer',
            'site_power_limit_kw' => 'float',
            'max_capacity_kw' => 'float',
            'is_active' => 'boolean',
            'tariff_per_kwh' => 'float',
        ];
    }
}
