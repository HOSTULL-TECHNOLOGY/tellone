<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VolunteerApplication extends Model
{
    protected $guarded = [];
    protected function casts(): array { return ['consent_at' => 'datetime']; }
    public function state(): BelongsTo { return $this->belongsTo(State::class); }
    public function lga(): BelongsTo { return $this->belongsTo(Lga::class); }
}
