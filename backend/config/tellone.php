<?php

/** Tell One log: the choices a member picks from. No free text, so nothing personal about the other person is typed. */
return [
    'relationships' => [
        'parent' => 'Parent',
        'sibling' => 'Brother or sister',
        'spouse' => 'Husband or wife',
        'child' => 'Son or daughter',
        'grandparent' => 'Grandparent',
        'uncle-aunt' => 'Uncle or aunt',
        'cousin' => 'Cousin',
        'other-relative' => 'Other relative',
        'friend' => 'Friend',
        'neighbour' => 'Neighbour',
        'colleague' => 'Colleague',
    ],
    'channels' => [
        'phone' => 'Phone call',
        'whatsapp-call' => 'WhatsApp call',
        'chat' => 'Chat or message',
        'in-person' => 'In person',
    ],
    'max_per_entry' => 50,
    // A member can log at most this many conversations a day (keeps the national count meaningful)
    'max_per_day' => 100,
];
