<?php

/*
 * Roles (PRD §2). Keys match the website (frontend/src/data/roles.ts).
 *  - two_factor: a second sign-in step is required to use this role's tools (SH-2)
 *  - scope: what the role is limited to (SH-4): state | lga | country | null (= nationwide / own records)
 *  - apply: members can apply for it from their dashboard; otherwise it is granted by the National team only
 */
return [
    'roles' => [
        'member' => ['label' => 'Member', 'two_factor' => false, 'scope' => null, 'apply' => false],
        'street-leader' => ['label' => 'Street Leader', 'two_factor' => true, 'scope' => 'lga', 'apply' => true],
        'ward-leader' => ['label' => 'Ward Leader', 'two_factor' => true, 'scope' => 'lga', 'apply' => true],
        'state-coordinator' => ['label' => 'State Coordinator & Focal Point', 'two_factor' => true, 'scope' => 'state', 'apply' => false],
        'country-coordinator' => ['label' => 'Country Coordinator (Diaspora)', 'two_factor' => true, 'scope' => 'country', 'apply' => true],
        'creator' => ['label' => 'Creator, Associate or Translator', 'two_factor' => true, 'scope' => null, 'apply' => true],
        'vendor' => ['label' => 'Vendor, Partner or Business', 'two_factor' => true, 'scope' => null, 'apply' => true],
        'aspirant' => ['label' => 'NDC Aspirant', 'two_factor' => true, 'scope' => null, 'apply' => true],
        'national' => ['label' => 'National Command Centre', 'two_factor' => true, 'scope' => null, 'apply' => false],
        'finance' => ['label' => 'Finance Controller', 'two_factor' => true, 'scope' => null, 'apply' => false],
        'safeguarding' => ['label' => 'Safeguarding Lead / Focal Point', 'two_factor' => true, 'scope' => 'state', 'apply' => false], // no state = National Lead
        'dpo' => ['label' => 'Data Protection Officer', 'two_factor' => true, 'scope' => null, 'apply' => false],
        'call-centre' => ['label' => 'Call Centre Agent', 'two_factor' => true, 'scope' => null, 'apply' => false],
        'shop-ops' => ['label' => 'Shop Operations', 'two_factor' => true, 'scope' => null, 'apply' => false],
        'delivery' => ['label' => 'Delivery Partner', 'two_factor' => true, 'scope' => null, 'apply' => false],
    ],
    // Roles anyone can check on the Verify page by member ID (field roles people meet in person). Staff roles such as
    // finance, safeguarding or DPO are not listed, so member IDs cannot be used to map the staff.
    'publicly_verifiable' => ['street-leader', 'ward-leader', 'state-coordinator', 'country-coordinator'],
    // State coordinators may decide applications for these roles inside their own state.
    'state_can_decide' => ['street-leader', 'ward-leader'],
];
