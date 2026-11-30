<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\URL;
use Throwable;

/** Plain-text account emails, sent immediately over SMTP (no queue worker needed). */
class Mailer
{
    public static function verificationLink(User $user): string
    {
        return URL::temporarySignedRoute('verification.verify', now()->addHours(24), ['id' => $user->id, 'hash' => sha1($user->email)]);
    }

    public static function sendVerification(User $user): bool
    {
        $link = self::verificationLink($user);
        $text = "Hello {$user->first_name},\n\nWelcome to TBH One. Please confirm your email address by opening this link (valid for 24 hours):\n\n{$link}\n\nIf you did not create a TBH One account, you can ignore this email.\n\nTBH One - Tell One, Bring One, Help One";
        return self::send($user->email, 'Confirm your email for TBH One', $text);
    }

    public static function sendPasswordReset(User $user, string $token): bool
    {
        $link = config('tbh.frontend_url').'/login/recover?token='.urlencode($token).'&email='.urlencode($user->email);
        $minutes = config('auth.passwords.users.expire', 60);
        $text = "Hello {$user->first_name},\n\nSomeone asked to reset the password for your TBH One account. Open this link to choose a new password (valid for {$minutes} minutes):\n\n{$link}\n\nIf this was not you, ignore this email; your password stays the same.\n\nTBH One";
        return self::send($user->email, 'Reset your TBH One password', $text);
    }

    public static function sendTwoFactor(User $user, string $code): bool
    {
        return self::send($user->email, 'Your TBH One sign-in code', "Hello {$user->first_name},\n\nYour TBH One sign-in code is: {$code}\n\nIt expires in 10 minutes. Never share this code. If you did not try to sign in, change your password.\n\nTBH One");
    }

    /** Receipt for an online contribution: what was paid, for which project, and whether it counts yet or is held. */
    public static function sendContributionReceipt(string $to, string $firstName, object $c, string $projectTitle): bool
    {
        $amount = '₦'.number_format((int) $c->amount_naira);
        $state = $c->status === 'held'
            ? "Your contribution is HELD for routine checks before it counts towards the project (all contributions from abroad, and large contributions, are checked). The finance team may contact you. If it cannot be accepted, it is returned to you."
            : "It now counts towards the project, and every naira is reported on the transparency page.";
        $text = "Hello {$firstName},\n\nThank you. TBH One received your contribution.\n\n"
            ."Project: {$projectTitle}\nAmount: {$amount}\nReference: {$c->reference}\nPayment reference: {$c->provider_ref}\nDate: {$c->received_on}\n\n"
            ."{$state}\n\nFollow the project's progress and proof of delivery on ".config('tbh.frontend_url')."/projects\n\n"
            ."TBH One will never ask you to pay into a personal account.\n\nTBH One";
        return self::send($to, 'Your TBH One contribution receipt ('.$c->reference.')', $text);
    }

    public static function sendRoleDecision(User $user, string $role, bool $approved, ?string $note): bool
    {
        $text = $approved
            ? "Hello {$user->first_name},\n\nYour application for {$role} has been approved. Sign in again to open your new dashboard; you will be asked for a code we email you.\n\n".($note ? "Note from the reviewer: {$note}\n\n" : '').'TBH One'
            : "Hello {$user->first_name},\n\nThank you for applying for {$role}. This time your application was not approved.\n\nReason: {$note}\n\nYou remain a TBH One member and can apply again later.\n\nTBH One";
        return self::send($user->email, 'Your TBH One application: '.$role, $text);
    }

    /**
     * To every National Safeguarding Lead (safeguarding role without a state) AND the SAFEGUARDING_ALERT_EMAIL inbox, so an
     * alert reaches someone even before any lead is assigned. Contains the reference only, never the report.
     * Returns how many addresses it was sent to.
     */
    public static function sendSafeguardingAlert(string $reference, string $what): int
    {
        $leads = \App\Models\RoleAssignment::where('role', 'safeguarding')->where('status', 'active')->whereNull('scope_type')->pluck('user_id');
        $to = User::whereIn('id', $leads)->pluck('email')->all();
        if ($fallback = config('safeguarding.alert_email')) $to[] = strtolower(trim($fallback));
        $to = array_values(array_unique(array_filter($to)));
        if (! $to) {
            Log::critical("Safeguarding alert for {$reference} reached NOBODY: assign a National Safeguarding Lead and set SAFEGUARDING_ALERT_EMAIL.");
            return 0;
        }
        $sent = 0;
        foreach ($to as $address) {
            $sent += (int) self::send($address, "[TBH One Safeguarding] {$reference}", "{$what}\n\nCase: {$reference}\nOpen your Safeguarding dashboard to read it (the report itself is never sent by email).\n\nTBH One");
        }
        if ($sent === 0) Log::critical("Safeguarding alert for {$reference} could not be emailed to anyone (SMTP failure).");
        return $sent;
    }

    private static function send(string $to, string $subject, string $text): bool
    {
        try {
            Mail::raw($text, fn ($m) => $m->to($to)->subject($subject));
            return true;
        } catch (Throwable $e) {
            // No email address in the log (personal data); the subject says which kind of email failed.
            Log::error('Mail "'.$subject.'" failed: '.$e->getMessage());
            return false;
        }
    }
}
