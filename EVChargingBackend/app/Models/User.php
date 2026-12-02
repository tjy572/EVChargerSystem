<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Illuminate\Support\Facades\Hash;

#[Fillable(['name', 'email', 'password', 'phone_number', 'is_active'])]
#[Hidden(['password', 'password_hash', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected $primaryKey = 'user_id';

    public function stations(): HasMany
    {
        return $this->hasMany(Station::class, 'operator_id');
    }

    public function chargingSessions(): HasMany
    {
        return $this->hasMany(ChargingSession::class, 'user_id', 'user_id');
    }

    public function batteryControlLogs(): HasMany
    {
        return $this->hasMany(BatteryControlLog::class, 'user_id', 'user_id');
    }

    public function getIdAttribute(): int
    {
        return (int) $this->attributes['user_id'];
    }

    public function getPasswordAttribute(): string
    {
        return (string) $this->attributes['password_hash'];
    }

    public function setPasswordAttribute(string $value): void
    {
        $this->attributes['password_hash'] = Hash::needsRehash($value) ? Hash::make($value) : $value;
    }

    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
        ];
    }
}
