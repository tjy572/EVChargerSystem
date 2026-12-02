<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('power_usage', function (Blueprint $table): void {
            $table->id('power_usage_id');
            $table->foreignId('charger_id')->constrained()->cascadeOnDelete();
            $table->decimal('power_kw', 10, 2);
            $table->decimal('energy_kwh', 10, 2);
            $table->timestamp('recorded_at');
            $table->index(['charger_id', 'recorded_at']);
        });

        Schema::create('load_alert', function (Blueprint $table): void {
            $table->id('alert_id');
            $table->foreignId('station_id')->constrained()->cascadeOnDelete();
            $table->decimal('current_load_kw', 10, 2);
            // Matches the report's data dictionary. The configured numeric limit remains on stations.
            $table->string('capacity_limit_kw', 255);
            $table->enum('alert_level', ['warning', 'critical']);
            $table->enum('alert_status', ['active', 'acknowledged', 'resolved', 'dismissed'])->default('active');
            $table->timestamp('detected_at');
            $table->timestamp('acknowledged_at')->nullable();
            $table->index(['station_id', 'alert_status', 'detected_at']);
        });

        Schema::create('charging_priority', function (Blueprint $table): void {
            $table->id('priority_id');
            $table->foreignId('charger_id')->constrained()->cascadeOnDelete();
            $table->enum('priority_level', ['high', 'medium', 'low']);
            $table->timestamp('effective_from');
            $table->timestamp('updated_at');
            $table->index(['charger_id', 'effective_from']);
        });

        if (Schema::hasColumn('chargers', 'priority')) {
            $now = now();
            DB::table('chargers')->select(['id', 'priority'])->orderBy('id')->chunk(500, function ($chargers) use ($now): void {
                foreach ($chargers as $charger) {
                    DB::table('charging_priority')->insert([
                        'charger_id' => $charger->id,
                        'priority_level' => in_array($charger->priority, ['high', 'medium', 'low'], true) ? $charger->priority : 'medium',
                        'effective_from' => $now,
                        'updated_at' => $now,
                    ]);
                }
            });

            Schema::table('chargers', function (Blueprint $table): void {
                $table->dropColumn('priority');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('charging_priority') && Schema::hasTable('chargers') && !Schema::hasColumn('chargers', 'priority')) {
            Schema::table('chargers', function (Blueprint $table): void {
                $table->string('priority', 10)->default('medium');
            });

            foreach (DB::table('charging_priority')->orderBy('priority_id')->get() as $priority) {
                DB::table('chargers')->where('id', $priority->charger_id)->update(['priority' => $priority->priority_level]);
            }
        }

        Schema::dropIfExists('charging_priority');
        Schema::dropIfExists('load_alert');
        Schema::dropIfExists('power_usage');
    }
};
