<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * FN-4 hold rules, the same for money recorded by the finance team and money paid online. A contribution is HELD
 * (it does not count until a finance user clears it) when it comes from outside Nigeria, or when the contributor's
 * total for the month reaches the ID-check or legal-review threshold (config/projects.php).
 */
class ContributionRules
{
    public static function holdReason(?string $email, ?string $phone, string $country, int $amountNaira, string $receivedOn): ?string
    {
        if (strtoupper($country) !== 'NG') return 'foreign_source';
        $month = substr($receivedOn, 0, 7);
        $sameMonth = ($email || $phone) ? (int) DB::table('contributions')->where('received_on', 'like', $month.'%')->whereNotIn('status', ['rejected'])
            ->where(fn ($w) => $w->when($email, fn ($q) => $q->orWhere('contributor_email', $email))->when($phone, fn ($q) => $q->orWhere('contributor_phone', $phone)))
            ->sum('amount_naira') : 0;
        $total = $sameMonth + $amountNaira;
        return match (true) {
            $total >= config('projects.legal_review_naira') => 'legal_review',
            $total >= config('projects.id_check_naira') => 'id_source_check',
            default => null,
        };
    }
}
