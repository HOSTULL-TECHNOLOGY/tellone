<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Consent extends Model
{
    public const PURPOSES = ['membership', 'sms_whatsapp', 'ai_calls', 'photos'];

    protected $guarded = [];

    protected function casts(): array
    {
        return ['granted' => 'boolean', 'granted_at' => 'datetime', 'withdrawn_at' => 'datetime'];
    }
}
