<?php

namespace App\Models;

use Database\Factories\ChargingSessionFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['charger_id', 'user_id', 'started_at', 'ended_at', 'energy_kwh', 'status', 'start_time', 'end_time', 'energy_consumed_kwh', 'session_status', 'total_amount'])]
class ChargingSession extends Model
{
    protected $table = 'charging_session';

    protected $primaryKey = 'charging_session_id';

    /** @use HasFactory<ChargingSessionFactory> */
    use HasFactory;

    public function charger(): BelongsTo
    {
        return $this->belongsTo(Charger::class, 'charger_id', 'charger_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id', 'user_id');
    }

    public function payment(): HasOne
    {
        return $this->hasOne(Payment::class, 'charging_session_id', 'charging_session_id');
    }

    public function getIdAttribute(): int
    {
        return (int) $this->attributes['charging_session_id'];
    }

    public function getStartedAtAttribute(): mixed
    {
        return $this->start_time;
    }

    public function setStartedAtAttribute(mixed $value): void
    {
        $this->attributes['start_time'] = $value;
    }

    public function getEndedAtAttribute(): mixed
    {
        return $this->end_time;
    }

    public function setEndedAtAttribute(mixed $value): void
    {
        $this->attributes['end_time'] = $value;
    }

    public function getEnergyKwhAttribute(): float
    {
        return (float) $this->attributes['energy_consumed_kwh'];
    }

    public function setEnergyKwhAttribute(mixed $value): void
    {
        $this->attributes['energy_consumed_kwh'] = $value;
    }

    public function getStatusAttribute(): string
    {
        return (string) $this->attributes['session_status'];
    }

    public function setStatusAttribute(string $value): void
    {
        $this->attributes['session_status'] = $value;
    }

    /**
     * Get the model's attribute casts.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'charger_id' => 'integer',
            'charging_session_id' => 'integer',
            'user_id' => 'integer',
            'start_time' => 'datetime',
            'end_time' => 'datetime',
            'energy_consumed_kwh' => 'float',
            'total_amount' => 'float',
        ];
    }
}
