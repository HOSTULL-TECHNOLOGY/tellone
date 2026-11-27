<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** Only reference data. No sample members, projects or figures are ever seeded. */
    public function run(): void
    {
        $this->call(GeographySeeder::class);
    }
}
