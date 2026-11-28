<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Impact Points ledger: one row per verified action. Nothing writes here until verified actions exist. */
class ImpactPointEntry extends Model
{
    public const UPDATED_AT = null;
    protected $guarded = [];
}
