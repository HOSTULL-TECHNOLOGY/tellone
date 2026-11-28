<?php

namespace App\Services\Sms;

interface SmsSender
{
    /** Returns the provider message id. Throws on failure. */
    public function send(string $e164, string $text): ?string;
}
