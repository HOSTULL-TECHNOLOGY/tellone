<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Str;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens;

    protected $fillable = [
        'first_name', 'last_name', 'email', 'password', 'phone', 'language', 'country', 'state_id', 'lga_id', 'ward',
        'first_action', 'referral_code', 'referred_by_id', 'adult_confirmed_at', 'terms_accepted_at', 'privacy_version',
    ];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'phone_verified_at' => 'datetime',
            'adult_confirmed_at' => 'datetime',
            'terms_accepted_at' => 'datetime',
            'last_login_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function state(): BelongsTo { return $this->belongsTo(State::class); }
    public function lga(): BelongsTo { return $this->belongsTo(Lga::class); }
    public function consents(): HasMany { return $this->hasMany(Consent::class); }
    public function roleAssignments(): HasMany { return $this->hasMany(RoleAssignment::class); }
    public function pointEntries(): HasMany { return $this->hasMany(ImpactPointEntry::class); }
    public function referrals(): HasMany { return $this->hasMany(User::class, 'referred_by_id'); }

    /** Active roles; every account is at least a Member. */
    public function roles(): array
    {
        $roles = $this->roleAssignments()->where('status', 'active')->pluck('role')->unique()->values()->all();
        return $roles ?: ['member'];
    }

    public static function newReferralCode(): string
    {
        do {
            $code = Str::upper(Str::random(8));
            $code = strtr($code, ['0' => '7', 'O' => 'P', '1' => '8', 'I' => 'J', 'L' => 'M']);
        } while (static::where('referral_code', $code)->exists());
        return $code;
    }
}
