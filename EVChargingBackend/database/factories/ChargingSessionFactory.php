<?php

namespace Database\Factories;

use App\Models\Charger;
use App\Models\ChargingSession;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ChargingSession>
 */
class ChargingSessionFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'charger_id' => Charger::factory(),
            'user_id' => User::factory(),
            'started_at' => fake()->dateTimeBetween('-1 day', 'now'),
            'ended_at' => null,
            'energy_kwh' => fake()->randomFloat(3, 0, 100),
            'status' => 'active',
        ];
    }
}
