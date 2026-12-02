<?php

namespace Database\Factories;

use App\Models\Charger;
use App\Models\Station;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Charger>
 */
class ChargerFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'station_id' => Station::factory(),
            'code' => fake()->unique()->bothify('CH-###'),
            'connector_type' => fake()->randomElement(['CCS2', 'Type 2', 'CHAdeMO', 'GB/T', 'Other']),
            'max_power_kw' => fake()->randomFloat(2, 7, 350),
            'status' => fake()->randomElement(['available', 'charging', 'offline', 'maintenance']),
        ];
    }
}
