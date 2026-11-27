<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/** 36 states + FCT and 774 LGAs, the same list (and slugs) the website uses. Same content as seed.sql. */
class GeographySeeder extends Seeder
{
    public function run(): void
    {
        $data = json_decode(file_get_contents(__DIR__.'/geography.json'), true);
        $now = now();
        DB::transaction(function () use ($data, $now) {
            foreach ($data as $i => $s) {
                $stateId = $i + 1;
                DB::table('states')->updateOrInsert(['slug' => $s['slug']], ['id' => $stateId, 'name' => $s['name'], 'capital' => $s['capital'], 'zone' => $s['zone'], 'created_at' => $now, 'updated_at' => $now]);
                $stateId = DB::table('states')->where('slug', $s['slug'])->value('id');
                foreach ($s['lgas'] as $l) {
                    DB::table('lgas')->updateOrInsert(['state_id' => $stateId, 'slug' => $l['slug']], ['name' => $l['name'], 'created_at' => $now, 'updated_at' => $now]);
                }
            }
        });
    }
}
