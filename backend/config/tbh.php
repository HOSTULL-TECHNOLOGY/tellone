<?php

return [
    // Where links in emails send people (the static website on the same domain).
    'frontend_url' => rtrim(env('FRONTEND_URL', env('APP_URL', 'http://localhost')), '/'),

    // Version of the privacy notice members accept at sign-up (stored with every consent).
    'privacy_version' => env('PRIVACY_VERSION', '2026-11'),

    // PRD GR-3 / EC-25: giveaways, broadcasts, paid ads and shop promotions stop here (WAT).
    'campaign_cutoff' => '2027-01-14T23:59:00+01:00',
    'election_day_start' => '2027-01-16T00:00:00+01:00',
    'post_election' => '2027-01-17T00:00:00+01:00',

    // PRD NF-9: contact, Gmail and WhatsApp import stay off until the DPO signs off. No code path turns this on.
    'contact_import_enabled' => false,

    'sms' => [
        'enabled' => (bool) env('SMS_ENABLED', false),
        'provider' => env('SMS_PROVIDER', 'africastalking'), // africastalking | log (log: local testing only, refused in production)
        'code_ttl_minutes' => 10,
        'max_attempts' => 5,
        'resend_cooldown_seconds' => 60,
    ],

    // A session that passed the second sign-in step (staff roles) lasts this long; member sessions last TOKEN_EXPIRATION_MINUTES.
    'elevated_session_hours' => (int) env('ELEVATED_SESSION_HOURS', 12),

    'limits' => [
        'register_per_ip_per_hour' => (int) env('LIMIT_REGISTER_PER_IP', 20),
        'login_per_ip_per_minute' => (int) env('LIMIT_LOGIN_PER_IP', 20),
        'login_failures_per_email' => 5, // per email + IP address, per 15 minutes, then locked for the rest of the window
        'login_failures_per_account_per_hour' => 20, // per email from any IP address (stops spread-out password guessing)
        'email_per_address_per_hour' => 5, // verification and reset emails
        'otp_per_phone_per_hour' => 5,
        'otp_per_ip_per_hour' => 30,
    ],
];
