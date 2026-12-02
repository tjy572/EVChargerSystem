<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stations', function (Blueprint $table): void {
            $table->decimal('tariff_per_kwh', 8, 4)->default(1.30);
        });

        Schema::table('payments', function (Blueprint $table): void {
            $table->decimal('rate_per_kwh', 8, 4)->default(1.30);
        });
    }

    public function down(): void
    {
        Schema::table('payments', function (Blueprint $table): void {
            $table->dropColumn('rate_per_kwh');
        });

        Schema::table('stations', function (Blueprint $table): void {
            $table->dropColumn('tariff_per_kwh');
        });
    }
};
