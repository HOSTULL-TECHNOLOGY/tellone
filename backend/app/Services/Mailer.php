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

    public static function sendRoleDecision(User $user, string $role, bool $approved, ?string $note): bool
    {
        $text = $approved
            ? "Hello {$user->first_name},\n\nYour application for {$role} has been approved. Sign in again to open your new dashboard; you will be asked for a code we email you.\n\n".($note ? "Note from the reviewer: {$note}\n\n" : '').'TBH One'
            : "Hello {$user->first_name},\n\nThank you for applying for {$role}. This time your application was not approved.\n\nReason: {$note}\n\nYou remain a TBH One member and can apply again later.\n\nTBH One";
        return self::send($user->email, 'Your TBH One application: '.$role, $text);
    }

    /** To every National Safeguarding Lead (safeguarding role without a state). Contains the reference only, never the report. */
    public static function sendSafeguardingAlert(string $reference, string $what): void
    {
        $leads = \App\Models\RoleAssignment::where('role', 'safeguarding')->where('status', 'active')->whereNull('scope_type')->pluck('user_id');
        foreach (User::whereIn('id', $leads)->get() as $u) {
            self::send($u->email, "[TBH One Safeguarding] {$reference}", "{$what}\n\nCase: {$reference}\nOpen your Safeguarding dashboard to read it (the report itself is never sent by email).\n\nTBH One");
        }
    }

    private static function send(string $to, string $subject, string $text): bool
    {
        try {
            Mail::raw($text, fn ($m) => $m->to($to)->subject($subject));
            return true;
        } catch (Throwable $e) {
            Log::error('Mail to '.$to.' failed: '.$e->getMessage());
            return false;
        }
    }
}
