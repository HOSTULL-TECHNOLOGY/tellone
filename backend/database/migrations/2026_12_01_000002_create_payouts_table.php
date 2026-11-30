<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Payouts (FN-2, FN-3): money going OUT of a project, to a supplier or a field leader. Requested by one finance user,
 * approved and released by others (the person who records a payout can never approve or release it). Only released
 * payouts count as "spent" on the public project page and the transparency report. New table only; nullable TIMESTAMPs.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('payouts')) Schema::create('payouts', function (Blueprint $t) {
            $t->id();
            $t->string('reference', 20)->unique();
            $t->foreignId('project_id')->constrained('projects');               // never cascade: the ledger is permanent
            $t->string('payee_name', 150);
            $t->enum('payee_type', ['supplier', 'leader', 'other']);
            $t->string('payee_account', 120);                                     // bank and account number (finance only)
            $t->string('invoice_ref', 80);
            $t->string('purpose', 300);                                           // shown publicly
            $t->unsignedBigInteger('amount_naira');
            $t->enum('status', ['requested', 'approved', 'released', 'rejected', 'cancelled'])->default('requested')->index();
            $t->unsignedBigInteger('requested_by_id');
            $t->unsignedBigInteger('approved_by_id')->nullable();
            $t->timestamp('approved_at')->nullable();
            $t->unsignedBigInteger('released_by_id')->nullable();
            $t->timestamp('released_at')->nullable()->index();
            $t->string('release_ref', 80)->nullable();                           // bank transfer reference
            $t->string('decision_note', 1000)->nullable();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payouts');
    }
};
