<?php

return [
    // Same-domain API with Bearer tokens only: no cookie/stateful SPA mode.
    'stateful' => [],
    'guard' => [],
    // Tokens expire after 30 days (minutes).
    'expiration' => (int) env('TOKEN_EXPIRATION_MINUTES', 60 * 24 * 30),
    'token_prefix' => env('SANCTUM_TOKEN_PREFIX', ''),
    'middleware' => [],
];
