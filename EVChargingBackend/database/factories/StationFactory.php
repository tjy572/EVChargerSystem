<?php

namespace Database\Factories;

use App\Models\Station;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Station>
 */
class StationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'operator_id' => null,
            'name' => fake()->company().' Charging Station',
            'address' => fake()->address(),
            'charger_count' => fake()->numberBetween(1, 24),
            'status' => fake()->randomElement(['active', 'inactive', 'maintenance']),
        ];
    }
}
