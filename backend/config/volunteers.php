<?php

/*
 * Public volunteer form (no account needed). The website reads these lists from GET /api/v1/volunteers/options, so the
 * form always offers exactly what the server accepts. DRAFT lists (27 Nov 2026): confirm the wording with the client.
 *
 * Volunteer applications are stored in our database only. They are NOT sent to Zoho CRM: the volunteer consent text does
 * not name Zoho (NDPA: nothing goes to a third party unless the consent names it).
 *
 * Length limits (database columns): interest 40 characters, availability 20, method 20. A test checks them.
 */
return [
    'options' => [
        'interest' => [
            'Voter education and Tell One',
            'Events and logistics',
            'Media, photos and video',
            'Social media and content',
            'Technology',
            'Translation',
            'Call centre and member support',
            'Community projects',
            'Something else',
        ],
        'availability' => [
            'A few hours a week',
            'Weekday evenings',
            'Weekends',
            'Full days if needed',
        ],
        'method' => [
            'In person',
            'Online',
            'Both',
        ],
    ],
];
