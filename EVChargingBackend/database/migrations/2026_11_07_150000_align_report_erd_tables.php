<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payment_method', function (Blueprint $table): void {
            $table->increments('payment_method_id');
            $table->string('method_name', 255)->unique();
            $table->string('provider_name', 255)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->useCurrent();
            $table->timestamp('updated_at')->useCurrent();
        });

        foreach ([['Credit Card', 'Stripe'], ['FPX', 'Stripe'], ['E-Wallet', null], ['QR Payment', null], ['Stripe Checkout', 'Stripe']] as [$name, $provider]) {
            DB::table('payment_method')->insert([
                'method_name' => $name,
                'provider_name' => $provider,
                'is_active' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        foreach ([
            'ALTER TABLE charging_station DROP CONSTRAINT stations_operator_id_foreign',
            'ALTER TABLE chargers DROP CONSTRAINT chargers_station_id_foreign',
            'ALTER TABLE charging_sessions DROP CONSTRAINT charging_sessions_charger_id_foreign',
            'ALTER TABLE power_usage DROP CONSTRAINT power_usage_charger_id_foreign',
            'ALTER TABLE charging_priority DROP CONSTRAINT charging_priority_charger_id_foreign',
            'ALTER TABLE load_alert DROP CONSTRAINT load_alert_station_id_foreign',
            'ALTER TABLE payments DROP CONSTRAINT payments_charging_session_id_foreign',
            'ALTER TABLE refunds DROP CONSTRAINT refunds_payment_id_foreign',
        ] as $statement) {
            DB::statement($statement);
        }

        Schema::table('users', function (Blueprint $table): void {
            $table->renameColumn('id', 'user_id');
            $table->renameColumn('password', 'password_hash');
            $table->string('phone_number', 11)->nullable();
            $table->boolean('is_active')->default(true);
            $table->string('role', 50)->default('operator')->change();
        });
        DB::table('users')->whereNull('created_at')->update(['created_at' => now()]);
        DB::table('users')->whereNull('updated_at')->update(['updated_at' => now()]);
        DB::statement('ALTER TABLE users ALTER COLUMN user_id TYPE integer USING user_id::integer');
        Schema::table('users', function (Blueprint $table): void {
            $table->timestamp('created_at')->useCurrent()->change();
            $table->timestamp('updated_at')->useCurrent()->change();
        });
        Schema::table('charging_station', function (Blueprint $table): void {
            $table->integer('operator_id')->nullable()->change();
        });
        DB::statement('ALTER TABLE charging_station ALTER COLUMN operator_id TYPE integer USING operator_id::integer');
        DB::statement('ALTER TABLE charging_station ADD CONSTRAINT stations_operator_id_foreign FOREIGN KEY (operator_id) REFERENCES users (user_id) ON DELETE SET NULL');

        Schema::rename('chargers', 'charger');
        Schema::table('charger', function (Blueprint $table): void {
            $table->renameColumn('id', 'charger_id');
            $table->renameColumn('code', 'charger_name');
            $table->string('charger_type', 255)->default('AC');
            $table->boolean('is_active')->default(true);
            $table->string('charger_name', 255)->change();
            $table->string('connector_type', 255)->change();
            $table->decimal('max_power_kw', 10, 2)->change();
        });
        DB::table('charger')->where('max_power_kw', '>=', 50)->update(['charger_type' => 'DC']);
        DB::table('charger')->whereIn('status', ['offline', 'maintenance'])->update(['is_active' => false]);
        DB::table('charger')->whereNull('created_at')->update(['created_at' => now()]);
        DB::table('charger')->whereNull('updated_at')->update(['updated_at' => now()]);
        DB::statement('ALTER TABLE charger DROP CONSTRAINT chargers_station_id_code_unique');
        DB::statement('ALTER TABLE charger ALTER COLUMN charger_id TYPE integer USING charger_id::integer');
        DB::statement('ALTER TABLE charger ADD CONSTRAINT charger_station_id_charger_name_unique UNIQUE (station_id, charger_name)');
        DB::statement('ALTER TABLE charger ADD CONSTRAINT charger_station_id_foreign FOREIGN KEY (station_id) REFERENCES charging_station (station_id) ON DELETE CASCADE');
        Schema::table('charger', function (Blueprint $table): void {
            $table->timestamp('created_at')->useCurrent()->change();
            $table->timestamp('updated_at')->useCurrent()->change();
        });

        Schema::rename('charging_sessions', 'charging_session');
        Schema::table('charging_session', function (Blueprint $table): void {
            $table->renameColumn('id', 'charging_session_id');
            $table->renameColumn('started_at', 'start_time');
            $table->renameColumn('ended_at', 'end_time');
            $table->renameColumn('energy_kwh', 'energy_consumed_kwh');
            $table->renameColumn('status', 'session_status');
            $table->integer('user_id')->nullable();
            $table->decimal('total_amount', 10, 2)->default(0);
            $table->decimal('energy_consumed_kwh', 10, 2)->change();
        });
        DB::table('charging_session')->whereNull('created_at')->update(['created_at' => now()]);
        DB::table('charging_session')->whereNull('updated_at')->update(['updated_at' => now()]);
        DB::statement("UPDATE charging_session cs SET user_id = COALESCE(s.operator_id, (SELECT user_id FROM users ORDER BY user_id LIMIT 1)) FROM charger c JOIN charging_station s ON s.station_id = c.station_id WHERE cs.charger_id = c.charger_id AND cs.user_id IS NULL");
        DB::table('charging_session')->whereNull('user_id')->update(['user_id' => DB::table('users')->orderBy('user_id')->value('user_id')]);
        DB::statement("UPDATE charging_session cs SET total_amount = COALESCE((SELECT p.amount FROM payments p WHERE p.charging_session_id = cs.charging_session_id), cs.energy_consumed_kwh * COALESCE((SELECT s.tariff_per_kwh FROM charger c JOIN charging_station s ON s.station_id = c.station_id WHERE c.charger_id = cs.charger_id), 0))");
        DB::statement('ALTER TABLE charging_session ALTER COLUMN charging_session_id TYPE integer USING charging_session_id::integer');
        DB::statement('ALTER TABLE charging_session ALTER COLUMN charger_id TYPE integer USING charger_id::integer');
        DB::statement('ALTER TABLE charging_session ALTER COLUMN user_id SET NOT NULL');
        DB::statement("ALTER TABLE charging_session ADD CONSTRAINT charging_session_session_status_check CHECK (session_status IN ('active', 'completed', 'cancelled', 'failed'))");
        DB::statement('ALTER TABLE charging_session ADD CONSTRAINT charging_session_user_id_foreign FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE RESTRICT');
        DB::statement('ALTER TABLE charging_session ADD CONSTRAINT charging_session_charger_id_foreign FOREIGN KEY (charger_id) REFERENCES charger (charger_id) ON DELETE CASCADE');
        Schema::table('charging_session', function (Blueprint $table): void {
            $table->timestamp('created_at')->useCurrent()->change();
            $table->timestamp('updated_at')->useCurrent()->change();
        });

        Schema::rename('payments', 'payment_transaction');
        Schema::table('payment_transaction', function (Blueprint $table): void {
            $table->renameColumn('id', 'transaction_id');
            $table->renameColumn('status', 'payment_status');
            $table->integer('payment_method_id')->nullable();
            $table->string('legacy_status', 24)->nullable();
            $table->timestamp('payment_date')->nullable();
            $table->string('gateway_reference', 255)->nullable();
        });
        DB::table('payment_transaction')->whereNull('created_at')->update(['created_at' => now()]);
        DB::table('payment_transaction')->whereNull('updated_at')->update(['updated_at' => now()]);
        foreach (DB::table('payment_transaction')->get() as $payment) {
            $methodName = match (strtolower((string) $payment->payment_method)) {
                'fpx' => 'FPX',
                'card', 'credit_card' => 'Credit Card',
                'wallet', 'e_wallet' => 'E-Wallet',
                'qr', 'qr_payment' => 'QR Payment',
                'stripe_checkout' => 'Stripe Checkout',
                default => ucfirst(str_replace('_', ' ', (string) $payment->payment_method)),
            };
            $methodId = DB::table('payment_method')->where('method_name', $methodName)->value('payment_method_id');
            if (! $methodId) {
                $methodId = DB::table('payment_method')->insertGetId([
                    'method_name' => $methodName,
                    'provider_name' => null,
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ], 'payment_method_id');
            }

            $oldStatus = (string) $payment->payment_status;
            DB::table('payment_transaction')->where('transaction_id', $payment->transaction_id)->update([
                'payment_method_id' => $methodId,
                'payment_date' => $payment->created_at ?? now(),
                'gateway_reference' => $payment->stripe_payment_intent_id ?: $payment->reference,
                'legacy_status' => $oldStatus === 'demo_paid' ? $oldStatus : null,
                'payment_status' => in_array($oldStatus, ['paid', 'demo_paid'], true) ? 'successful' : (in_array($oldStatus, ['pending', 'failed', 'refunded', 'successful'], true) ? $oldStatus : 'failed'),
            ]);
        }
        DB::statement('ALTER TABLE payment_transaction ALTER COLUMN transaction_id TYPE integer USING transaction_id::integer');
        DB::statement('ALTER TABLE payment_transaction ALTER COLUMN charging_session_id TYPE integer USING charging_session_id::integer');
        DB::statement('ALTER TABLE payment_transaction ALTER COLUMN payment_method_id SET NOT NULL');
        DB::statement('ALTER TABLE payment_transaction ALTER COLUMN payment_date SET NOT NULL');
        DB::statement("ALTER TABLE payment_transaction ADD CONSTRAINT payment_transaction_payment_status_check CHECK (payment_status IN ('pending', 'successful', 'failed', 'refunded'))");
        DB::statement('ALTER TABLE payment_transaction ADD CONSTRAINT payment_transaction_charging_session_id_foreign FOREIGN KEY (charging_session_id) REFERENCES charging_session (charging_session_id) ON DELETE RESTRICT');
        DB::statement('ALTER TABLE payment_transaction ADD CONSTRAINT payment_transaction_payment_method_id_foreign FOREIGN KEY (payment_method_id) REFERENCES payment_method (payment_method_id) ON DELETE RESTRICT');
        Schema::table('payment_transaction', function (Blueprint $table): void {
            $table->timestamp('created_at')->useCurrent()->change();
            $table->timestamp('updated_at')->useCurrent()->change();
        });

        Schema::rename('refunds', 'refund');
        Schema::table('refund', function (Blueprint $table): void {
            $table->renameColumn('id', 'refund_id');
            $table->renameColumn('payment_id', 'transaction_id');
            $table->renameColumn('amount', 'refund_amount');
            $table->renameColumn('reason', 'refund_reason');
            $table->renameColumn('status', 'refund_status');
            $table->boolean('is_legacy_test')->default(false);
            $table->timestamp('request_date')->nullable();
            $table->timestamp('processed_date')->nullable();
            $table->string('refund_reason', 255)->change();
        });
        DB::table('refund')->whereNull('created_at')->update(['created_at' => now()]);
        DB::table('refund')->whereNull('updated_at')->update(['updated_at' => now()]);
        foreach (DB::table('refund')->get() as $refund) {
            $oldStatus = (string) $refund->refund_status;
            DB::table('refund')->where('refund_id', $refund->refund_id)->update([
                'refund_status' => match ($oldStatus) {
                    'processing' => 'approved',
                    'processed', 'demo_refunded' => 'refunded',
                    'pending' => 'pending',
                    'failed' => 'failed',
                    default => 'rejected',
                },
                'is_legacy_test' => $oldStatus === 'demo_refunded',
                'request_date' => $refund->created_at ?? now(),
                'processed_date' => in_array($oldStatus, ['processed', 'demo_refunded'], true) ? ($refund->updated_at ?? now()) : null,
            ]);
        }
        DB::statement('ALTER TABLE refund ALTER COLUMN refund_id TYPE integer USING refund_id::integer');
        DB::statement('ALTER TABLE refund ALTER COLUMN transaction_id TYPE integer USING transaction_id::integer');
        DB::statement("ALTER TABLE refund ADD CONSTRAINT refund_refund_status_check CHECK (refund_status IN ('pending', 'approved', 'rejected', 'refunded', 'failed'))");
        DB::statement('ALTER TABLE refund ADD CONSTRAINT refund_transaction_id_foreign FOREIGN KEY (transaction_id) REFERENCES payment_transaction (transaction_id) ON DELETE RESTRICT');
        Schema::table('refund', function (Blueprint $table): void {
            $table->timestamp('created_at')->useCurrent()->change();
            $table->timestamp('updated_at')->useCurrent()->change();
        });

        foreach ([
            'ALTER TABLE power_usage ALTER COLUMN power_usage_id TYPE integer USING power_usage_id::integer',
            'ALTER TABLE power_usage ALTER COLUMN charger_id TYPE integer USING charger_id::integer',
            'ALTER TABLE charging_priority ALTER COLUMN priority_id TYPE integer USING priority_id::integer',
            'ALTER TABLE charging_priority ALTER COLUMN charger_id TYPE integer USING charger_id::integer',
            'ALTER TABLE load_alert ALTER COLUMN alert_id TYPE integer USING alert_id::integer',
        ] as $statement) {
            DB::statement($statement);
        }
        DB::statement('ALTER TABLE power_usage ADD CONSTRAINT power_usage_charger_id_foreign FOREIGN KEY (charger_id) REFERENCES charger (charger_id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE charging_priority ADD CONSTRAINT charging_priority_charger_id_foreign FOREIGN KEY (charger_id) REFERENCES charger (charger_id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE load_alert ADD CONSTRAINT load_alert_station_id_foreign FOREIGN KEY (station_id) REFERENCES charging_station (station_id) ON DELETE CASCADE');

        Schema::create('battery', function (Blueprint $table): void {
            $table->increments('battery_id');
            $table->integer('station_id');
            $table->string('battery_name', 255);
            $table->decimal('capacity_kwh', 10, 2);
            $table->decimal('state_of_charge', 5, 2);
            $table->enum('operating_mode', ['charging', 'discharging', 'idle']);
            $table->decimal('temperature', 4, 2);
            $table->enum('connection_status', ['online', 'offline', 'faulty']);
            $table->timestamp('created_at')->useCurrent();
            $table->timestamp('updated_at')->useCurrent();
            $table->foreign('station_id')->references('station_id')->on('charging_station')->cascadeOnDelete();
        });
        Schema::create('battery_energy_usage', function (Blueprint $table): void {
            $table->increments('usage_id');
            $table->integer('battery_id');
            $table->decimal('charged_energy_kwh', 10, 2)->default(0);
            $table->decimal('discharged_energy_kwh', 10, 2)->default(0);
            $table->decimal('stored_energy_kwh', 10, 2);
            $table->timestamp('recorded_at')->useCurrent();
            $table->foreign('battery_id')->references('battery_id')->on('battery')->cascadeOnDelete();
        });
        Schema::create('battery_health_record', function (Blueprint $table): void {
            $table->increments('health_record_id');
            $table->integer('battery_id');
            $table->decimal('state_of_health', 10, 2);
            $table->integer('cycle_count')->default(0);
            $table->decimal('temperature', 4, 2);
            $table->string('fault_status', 255)->nullable();
            $table->enum('maintenance_status', ['healthy', 'attention_required', 'maintenance_due', 'critical']);
            $table->timestamp('recorded_at')->useCurrent();
            $table->foreign('battery_id')->references('battery_id')->on('battery')->cascadeOnDelete();
        });
        Schema::create('battery_control_log', function (Blueprint $table): void {
            $table->increments('control_log_id');
            $table->integer('battery_id');
            $table->integer('user_id');
            $table->enum('previous_mode', ['charging', 'discharging', 'idle']);
            $table->enum('new_mode', ['charging', 'discharging', 'idle']);
            $table->decimal('power_limit_kw', 10, 2)->nullable();
            $table->enum('command_status', ['pending', 'successful', 'failed', 'rejected']);
            $table->timestamp('executed_at')->useCurrent();
            $table->string('remarks', 255)->nullable();
            $table->foreign('battery_id')->references('battery_id')->on('battery')->cascadeOnDelete();
            $table->foreign('user_id')->references('user_id')->on('users')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        if (DB::table('battery')->exists()
            || DB::table('battery_energy_usage')->exists()
            || DB::table('battery_health_record')->exists()
            || DB::table('battery_control_log')->exists()
            || DB::table('users')->whereNotNull('phone_number')->exists()
            || DB::table('payment_method')->whereNotIn('method_name', ['Credit Card', 'FPX', 'E-Wallet', 'QR Payment', 'Stripe Checkout'])->exists()) {
            throw new RuntimeException('Cannot roll back report alignment while battery records exist. Export those records first.');
        }

        Schema::dropIfExists('battery_control_log');
        Schema::dropIfExists('battery_health_record');
        Schema::dropIfExists('battery_energy_usage');
        Schema::dropIfExists('battery');

        foreach ([
            'ALTER TABLE power_usage DROP CONSTRAINT power_usage_charger_id_foreign',
            'ALTER TABLE charging_priority DROP CONSTRAINT charging_priority_charger_id_foreign',
            'ALTER TABLE refund DROP CONSTRAINT refund_transaction_id_foreign',
            'ALTER TABLE payment_transaction DROP CONSTRAINT payment_transaction_charging_session_id_foreign',
            'ALTER TABLE payment_transaction DROP CONSTRAINT payment_transaction_payment_method_id_foreign',
            'ALTER TABLE charging_session DROP CONSTRAINT charging_session_user_id_foreign',
            'ALTER TABLE charging_session DROP CONSTRAINT charging_session_charger_id_foreign',
            'ALTER TABLE charger DROP CONSTRAINT charger_station_id_foreign',
            'ALTER TABLE charging_station DROP CONSTRAINT stations_operator_id_foreign',
        ] as $statement) {
            DB::statement($statement);
        }

        DB::statement('ALTER TABLE refund DROP CONSTRAINT refund_refund_status_check');
        DB::statement("UPDATE refund SET refund_status = CASE WHEN is_legacy_test THEN 'demo_refunded' WHEN refund_status = 'approved' THEN 'processing' WHEN refund_status = 'refunded' THEN 'processed' ELSE refund_status END");
        DB::statement('ALTER TABLE payment_transaction DROP CONSTRAINT payment_transaction_payment_status_check');
        DB::statement("UPDATE payment_transaction SET payment_status = CASE WHEN legacy_status IS NOT NULL THEN legacy_status WHEN payment_status = 'successful' THEN 'paid' ELSE payment_status END");

        DB::statement('ALTER TABLE users ALTER COLUMN user_id TYPE bigint USING user_id::bigint');
        DB::statement('ALTER TABLE charging_station ALTER COLUMN operator_id TYPE bigint USING operator_id::bigint');
        DB::statement('ALTER TABLE charger ALTER COLUMN charger_id TYPE bigint USING charger_id::bigint');
        DB::statement('ALTER TABLE charging_session ALTER COLUMN charger_id TYPE bigint USING charger_id::bigint');
        DB::statement('ALTER TABLE charging_session ALTER COLUMN charging_session_id TYPE bigint USING charging_session_id::bigint');
        DB::statement('ALTER TABLE payment_transaction ALTER COLUMN charging_session_id TYPE bigint USING charging_session_id::bigint');
        DB::statement('ALTER TABLE payment_transaction ALTER COLUMN transaction_id TYPE bigint USING transaction_id::bigint');
        DB::statement('ALTER TABLE refund ALTER COLUMN transaction_id TYPE bigint USING transaction_id::bigint');
        DB::statement('ALTER TABLE refund ALTER COLUMN refund_id TYPE bigint USING refund_id::bigint');
        DB::statement('ALTER TABLE power_usage ALTER COLUMN charger_id TYPE bigint USING charger_id::bigint');
        DB::statement('ALTER TABLE power_usage ALTER COLUMN power_usage_id TYPE bigint USING power_usage_id::bigint');
        DB::statement('ALTER TABLE charging_priority ALTER COLUMN charger_id TYPE bigint USING charger_id::bigint');
        DB::statement('ALTER TABLE charging_priority ALTER COLUMN priority_id TYPE bigint USING priority_id::bigint');
        DB::statement('ALTER TABLE load_alert ALTER COLUMN alert_id TYPE bigint USING alert_id::bigint');

        Schema::table('refund', function (Blueprint $table): void {
            $table->dropColumn(['is_legacy_test', 'request_date', 'processed_date']);
            $table->renameColumn('refund_status', 'status');
            $table->renameColumn('refund_reason', 'reason');
            $table->renameColumn('refund_amount', 'amount');
            $table->renameColumn('transaction_id', 'payment_id');
            $table->renameColumn('refund_id', 'id');
            $table->string('reason', 40)->change();
            $table->string('status', 20)->change();
        });
        Schema::rename('refund', 'refunds');

        Schema::table('payment_transaction', function (Blueprint $table): void {
            $table->dropColumn(['payment_method_id', 'legacy_status', 'payment_date', 'gateway_reference']);
            $table->renameColumn('payment_status', 'status');
            $table->renameColumn('transaction_id', 'id');
        });
        Schema::rename('payment_transaction', 'payments');
        Schema::dropIfExists('payment_method');

        Schema::table('charging_session', function (Blueprint $table): void {
            $table->dropCheck('charging_session_session_status_check');
            $table->dropColumn(['user_id', 'total_amount']);
            $table->renameColumn('session_status', 'status');
            $table->renameColumn('energy_consumed_kwh', 'energy_kwh');
            $table->renameColumn('end_time', 'ended_at');
            $table->renameColumn('start_time', 'started_at');
            $table->renameColumn('charging_session_id', 'id');
        });
        Schema::rename('charging_session', 'charging_sessions');

        Schema::table('charger', function (Blueprint $table): void {
            $table->dropUnique('charger_station_id_charger_name_unique');
            $table->dropColumn(['charger_type', 'is_active']);
            $table->renameColumn('charger_name', 'code');
            $table->renameColumn('charger_id', 'id');
            $table->string('connector_type', 30)->change();
            $table->decimal('max_power_kw', 6, 2)->change();
        });
        DB::statement('ALTER TABLE charger ADD CONSTRAINT chargers_station_id_code_unique UNIQUE (station_id, code)');
        Schema::rename('charger', 'chargers');

        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn(['phone_number', 'is_active']);
            $table->renameColumn('password_hash', 'password');
            $table->renameColumn('user_id', 'id');
            $table->string('role', 255)->default('operator')->change();
            $table->timestamp('created_at')->nullable()->default(null)->change();
            $table->timestamp('updated_at')->nullable()->default(null)->change();
        });

        DB::statement('ALTER TABLE charging_station ADD CONSTRAINT stations_operator_id_foreign FOREIGN KEY (operator_id) REFERENCES users (id) ON DELETE SET NULL');
        DB::statement('ALTER TABLE chargers ADD CONSTRAINT chargers_station_id_foreign FOREIGN KEY (station_id) REFERENCES charging_station (station_id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE charging_sessions ADD CONSTRAINT charging_sessions_charger_id_foreign FOREIGN KEY (charger_id) REFERENCES chargers (id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE power_usage ADD CONSTRAINT power_usage_charger_id_foreign FOREIGN KEY (charger_id) REFERENCES chargers (id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE charging_priority ADD CONSTRAINT charging_priority_charger_id_foreign FOREIGN KEY (charger_id) REFERENCES chargers (id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE load_alert ADD CONSTRAINT load_alert_station_id_foreign FOREIGN KEY (station_id) REFERENCES charging_station (station_id) ON DELETE CASCADE');
        DB::statement('ALTER TABLE payments ADD CONSTRAINT payments_charging_session_id_foreign FOREIGN KEY (charging_session_id) REFERENCES charging_sessions (id) ON DELETE RESTRICT');
        DB::statement('ALTER TABLE refunds ADD CONSTRAINT refunds_payment_id_foreign FOREIGN KEY (payment_id) REFERENCES payments (id) ON DELETE RESTRICT');
    }
};
