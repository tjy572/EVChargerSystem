<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::rename('stations', 'charging_station');

        Schema::table('charging_station', function (Blueprint $table): void {
            $table->renameColumn('id', 'station_id');
            $table->renameColumn('name', 'station_name');
        });

        Schema::table('charging_station', function (Blueprint $table): void {
            $table->string('station_name', 255)->change();
            $table->text('address')->change();
            $table->string('location', 255)->default('');
            $table->decimal('max_capacity_kw', 10, 2)->default(0);
            $table->string('station_type', 50)->default('General');
            $table->boolean('is_active')->default(true);
        });

        DB::table('charging_station')->orderBy('station_id')->chunk(200, function ($stations): void {
            foreach ($stations as $station) {
                $chargerCapacity = (float) DB::table('chargers')
                    ->where('station_id', $station->station_id)
                    ->sum('max_power_kw');
                $maxCapacity = $station->site_power_limit_kw ?? $chargerCapacity;

                DB::table('charging_station')->where('station_id', $station->station_id)->update([
                    'location' => mb_substr((string) $station->address, 0, 255),
                    'max_capacity_kw' => number_format((float) $maxCapacity, 2, '.', ''),
                    'station_type' => 'General',
                    'is_active' => $station->status !== 'inactive',
                ]);
            }
        });

        DB::table('charging_station')->whereNull('created_at')->update(['created_at' => now()]);
        DB::table('charging_station')->whereNull('updated_at')->update(['updated_at' => now()]);

        DB::statement('ALTER TABLE chargers DROP CONSTRAINT chargers_station_id_foreign');
        DB::statement('ALTER TABLE load_alert DROP CONSTRAINT load_alert_station_id_foreign');
        DB::statement('ALTER TABLE charging_station ALTER COLUMN station_id TYPE integer USING station_id::integer');
        DB::statement('ALTER TABLE chargers ALTER COLUMN station_id TYPE integer USING station_id::integer');
        DB::statement('ALTER TABLE load_alert ALTER COLUMN station_id TYPE integer USING station_id::integer');
        DB::statement('ALTER TABLE chargers ADD CONSTRAINT chargers_station_id_foreign FOREIGN KEY (station_id) REFERENCES charging_station (station_id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE load_alert ADD CONSTRAINT load_alert_station_id_foreign FOREIGN KEY (station_id) REFERENCES charging_station (station_id) ON DELETE CASCADE');

        Schema::table('charging_station', function (Blueprint $table): void {
            $table->timestamp('created_at')->useCurrent()->change();
            $table->timestamp('updated_at')->useCurrent()->change();
        });
    }

    public function down(): void
    {
        Schema::table('charging_station', function (Blueprint $table): void {
            $table->timestamp('created_at')->nullable()->default(null)->change();
            $table->timestamp('updated_at')->nullable()->default(null)->change();
        });

        DB::statement('ALTER TABLE chargers DROP CONSTRAINT chargers_station_id_foreign');
        DB::statement('ALTER TABLE load_alert DROP CONSTRAINT load_alert_station_id_foreign');
        DB::statement('ALTER TABLE charging_station ALTER COLUMN station_id TYPE bigint USING station_id::bigint');
        DB::statement('ALTER TABLE chargers ALTER COLUMN station_id TYPE bigint USING station_id::bigint');
        DB::statement('ALTER TABLE load_alert ALTER COLUMN station_id TYPE bigint USING station_id::bigint');
        DB::statement('ALTER TABLE chargers ADD CONSTRAINT chargers_station_id_foreign FOREIGN KEY (station_id) REFERENCES charging_station (station_id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE load_alert ADD CONSTRAINT load_alert_station_id_foreign FOREIGN KEY (station_id) REFERENCES charging_station (station_id) ON DELETE CASCADE');

        Schema::table('charging_station', function (Blueprint $table): void {
            $table->dropColumn(['location', 'max_capacity_kw', 'station_type', 'is_active']);
            $table->renameColumn('station_name', 'name');
            $table->renameColumn('station_id', 'id');
        });

        Schema::rename('charging_station', 'stations');
    }
};
