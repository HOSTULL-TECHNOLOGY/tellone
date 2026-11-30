<?php

return [
    // Concept Note §5 funding categories (also the public spend-report categories)
    'categories' => [
        'team' => 'Team', 'technology' => 'Technology', 'voter_contact' => 'Voter contact', 'media' => 'Media & promotion',
        'street_activation' => 'Street activation', 'community' => 'Community projects', 'rewards' => 'Rewards & giveaways',
    ],
    'statuses' => ['draft', 'published', 'funded', 'delivering', 'delivered', 'closed'],
    // PRD Decision 4: ID + source-of-funds checks from this amount (one payment or one contributor in a month) ...
    'id_check_naira' => (int) env('CONTRIBUTION_ID_CHECK_NAIRA', 1000000),
    // ... and legal review before the money is used from this amount.
    // Online payments (Paystack): smallest and largest single payment in naira
    'online_min_naira' => (int) env('ONLINE_PAYMENT_MIN_NAIRA', 500),
    'online_max_naira' => (int) env('ONLINE_PAYMENT_MAX_NAIRA', 10000000),
    'legal_review_naira' => (int) env('CONTRIBUTION_LEGAL_REVIEW_NAIRA', 5000000),
];
