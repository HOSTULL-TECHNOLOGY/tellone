<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Online contributions through Paystack. One row per checkout started; when Paystack confirms the payment, a row is
 * added to the contributions ledger (with the same hold rules as money recorded by hand) and linked here. Card
 * details never reach TBH One. New table only; TIMESTAMP columns are nullable.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('online_payments')) Schema::create('online_payments', function (Blueprint $t) {
            $t->id();
            $t->string('reference', 40)->unique();
            $t->foreignId('project_id')->constrained('projects');
            $t->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('contributor_name', 150);
            $t->string('contributor_email', 191);
            $t->string('contributor_phone', 20)->nullable();
            $t->char('declared_country', 2)->default('NG');
            $t->unsignedBigInteger('amount_naira');
            $t->enum('status', ['started', 'paid', 'failed'])->default('started')->index();
            $t->string('channel', 30)->nullable();
            $t->char('card_country', 2)->nullable();
            $t->unsignedBigInteger('paid_naira')->nullable();
            $t->unsignedBigInteger('fees_kobo')->nullable();
            $t->string('gateway_response', 120)->nullable();
            $t->timestamp('paid_at')->nullable();
            $t->foreignId('contribution_id')->nullable()->constrained('contributions');
            $t->timestamp('consent_at')->nullable();
            $t->string('privacy_version', 20)->nullable();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('online_payments');
    }
};
