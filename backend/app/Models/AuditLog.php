<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** SH-14 audit trail. Stores ids, action names and changed field NAMES; never passwords, codes or field values. */
class AuditLog extends Model
{
    public const UPDATED_AT = null;
    protected $guarded = [];
    protected function casts(): array { return ['meta' => 'array']; }

    public static function record(string $action, ?int $actorId, ?string $subjectType = null, ?int $subjectId = null, array $meta = []): void
    {
        static::create([
            'actor_user_id' => $actorId,
            'action' => $action,
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'meta' => $meta ?: null,
            'ip_address' => request()?->ip(),
        ]);
    }
}
