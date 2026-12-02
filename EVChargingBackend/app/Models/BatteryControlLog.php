<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['battery_id', 'user_id', 'previous_mode', 'new_mode', 'power_limit_kw', 'command_status', 'executed_at', 'remarks'])]
class BatteryControlLog extends Model
{
    public $timestamps = false;

    protected $table = 'battery_control_log';

    protected $primaryKey = 'control_log_id';

    public function battery(): BelongsTo
    {
        return $this->belongsTo(Battery::class, 'battery_id', 'battery_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id', 'user_id');
    }

    protected function casts(): array
    {
        return [
            'control_log_id' => 'integer',
            'battery_id' => 'integer',
            'user_id' => 'integer',
            'power_limit_kw' => 'float',
            'executed_at' => 'datetime',
        ];
    }
}
