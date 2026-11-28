<?php

/*
 * Zoho CRM Web-to-Lead for new MEMBERS. Keys come ONLY from .env, never from code, the website or Git.
 * Field NAMES are the form's names (LEADCF… or standard names); empty = that field is not sent.
 * Field VALUES that Zoho matches against picklists live in 'values' below: changing a Zoho picklist value or our
 * wording is a one-line change here.
 */
return [
    'enabled' => (bool) env('ZOHO_ENABLED', false),
    'webform_url' => env('ZOHO_WEBFORM_URL', 'https://crm.zoho.com/crm/WebToLeadForm'),
    'xnqsjsdp' => env('ZOHO_XNQSJSDP'),
    'xmiwtld' => env('ZOHO_XMIWTLD'),
    'action_type' => env('ZOHO_ACTION_TYPE', 'TGVhZHM='),     // base64 of "Leads"
    'return_url' => env('ZOHO_RETURN_URL', 'null'),
    'timeout' => (float) env('ZOHO_TIMEOUT', 6),                // seconds; the send happens after the response
    'max_attempts' => (int) env('ZOHO_MAX_ATTEMPTS', 6),

    // Only members whose consent text named Zoho are sent (privacy notice version on their membership consent).
    'min_privacy_version' => env('ZOHO_MIN_PRIVACY_VERSION', '2026-11-06'),

    'fields' => [
        'state' => env('ZOHO_FIELD_STATE', 'LEADCF8'),            // State of Residence (members living in Nigeria)
        'lga' => env('ZOHO_FIELD_LGA', 'LEADCF6'),                // LGA of Residence (members living in Nigeria)
        'ward' => env('ZOHO_FIELD_WARD', 'LEADCF9'),
        'country' => env('ZOHO_FIELD_COUNTRY', 'LEADCF17'),       // only for members living outside Nigeria
        'language' => env('ZOHO_FIELD_LANGUAGE', 'LEADCF19'),
        'first_action' => env('ZOHO_FIELD_FIRST_ACTION', 'LEADCF20'),
        'family_state' => env('ZOHO_FIELD_FAMILY_STATE', ''),     // diaspora: Nigerian state of the family
        'family_lga' => env('ZOHO_FIELD_FAMILY_LGA', ''),         // diaspora: LGA of the family
        'member_id' => env('ZOHO_FIELD_MEMBER_ID', ''),
        'consent_at' => env('ZOHO_FIELD_CONSENT_AT', ''),
        'privacy_version' => env('ZOHO_FIELD_PRIVACY_VERSION', ''),
        'lead_source' => env('ZOHO_FIELD_LEAD_SOURCE', ''),       // e.g. "Lead Source" if added to the form
    ],

    'values' => [
        'lead_source' => env('ZOHO_LEAD_SOURCE_VALUE', 'TBH One website'),
        'language' => ['en' => 'English', 'pcm' => 'Naija', 'yo' => 'Yoruba', 'ha' => 'Hausa', 'ig' => 'Igbo'],
        // Must match the LEADCF20 picklist EXACTLY (current long values copied from the form, including its
        // missing spaces). When Zoho switches to short values, change these three lines to Tell One / Bring One / Help One.
        'first_action' => [
            'tell' => 'Tell one (I live abroad and will tell my family at home)',
            'bring' => 'Bring one(I will bring one friend or family member who is sitting on the fence)',
            'help' => 'Help one(I will financially support one person or a community project)',
        ],
    ],

    // Never sent, whatever is configured: Zoho's password fields and anything named like a password.
    'never_send' => ['LEADCF16', 'LEADCF18'],
];
