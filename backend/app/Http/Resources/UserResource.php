<?php

namespace App\Http\Resources;

use App\Models\User;

class UserResource
{
    public static function make(User $u): array
    {
        $u->loadMissing('state', 'lga');
        return [
            'id' => $u->id,
            'first_name' => $u->first_name,
            'last_name' => $u->last_name,
            'email' => $u->email,
            'email_verified' => $u->email_verified_at !== null,
            'phone' => $u->phone,
            'phone_verified' => $u->phone_verified_at !== null,
            'language' => $u->language,
            'country' => $u->country,
            'state' => $u->state ? ['slug' => $u->state->slug, 'name' => $u->state->name] : null,
            'lga' => $u->lga ? ['slug' => $u->lga->slug, 'name' => $u->lga->name] : null,
            'ward' => $u->ward,
            'first_action' => $u->first_action,
            'referral_code' => $u->referral_code,
            'joined_at' => $u->created_at?->toIso8601String(),
            'roles' => $u->roles(),
        ];
    }
}
