<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['station_id', 'current_load_kw', 'capacity_limit_kw', 'alert_level', 'alert_status', 'detected_at', 'acknowledged_at'])]
class LoadAlert extends Model
{
    protected $table = 'load_alert';

    public $timestamps = false;

    protected $primaryKey = 'alert_id';

    public function station(): BelongsTo
    {
        return $this->belongsTo(Station::class, 'station_id', 'station_id');
    }

    protected function casts(): array
    {
        return [
            'station_id' => 'integer',
            'current_load_kw' => 'float',
            'detected_at' => 'datetime',
            'acknowledged_at' => 'datetime',
        ];
    }
}
