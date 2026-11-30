<?php

return [
    // Paystack (online project contributions). Keys come from the Paystack dashboard into the server's .env only.
    // Without PAYSTACK_SECRET_KEY online payments stay switched off (the site says so). sk_test_… = test mode.
    'paystack' => [
        'secret' => env('PAYSTACK_SECRET_KEY'),
        'base_url' => env('PAYSTACK_BASE_URL', 'https://api.paystack.co'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],


    'africastalking' => [
        'username' => env('AT_USERNAME'),          // "sandbox" in the sandbox; your app username in production
        'api_key' => env('AT_API_KEY'),
        'sender_id' => env('AT_SENDER_ID'),        // optional; approved alphanumeric sender ID
        'environment' => env('AT_ENVIRONMENT', 'sandbox'), // sandbox | production
        'base_url' => env('AT_BASE_URL'),          // leave empty (testing only)
    ],

];
