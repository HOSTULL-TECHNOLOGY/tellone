<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CrmSync extends Model
{
    protected $table = 'crm_sync';
    protected $guarded = [];
    protected function casts(): array { return ['next_attempt_at' => 'datetime', 'sent_at' => 'datetime']; }
}
