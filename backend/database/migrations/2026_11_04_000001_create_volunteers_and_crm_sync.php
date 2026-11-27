<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Volunteer applications (public form) and the Zoho CRM sync log.
 * GUARDRAIL (PRD GR-1): no voting intention, PVC number or polling unit, here or in anything sent to Zoho.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('volunteer_applications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('first_name', 40);
            $table->string('last_name', 80);
            $table->string('email', 100)->index();
            $table->string('phone', 30);
            $table->string('interest', 40);
            $table->string('availability', 20);
            $table->string('method', 20);
            $table->foreignId('state_id')->constrained('states')->restrictOnDelete();
            $table->foreignId('lga_id')->constrained('lgas')->restrictOnDelete();
            $table->text('skills')->nullable();
            $table->text('motivation')->nullable();
            $table->text('why_volunteer')->nullable();
            // Explicit default: with explicit_defaults_for_timestamp OFF, a bare TIMESTAMP NOT NULL becomes
            // ON UPDATE CURRENT_TIMESTAMP and every update would rewrite when consent was given.
            $table->timestamp('consent_at')->useCurrent();
            $table->string('privacy_version', 20);
            $table->string('ip_address', 45)->nullable();
            $table->timestamps();
        });

        Schema::create('crm_sync', function (Blueprint $table) {
            $table->id();
            $table->string('entity', 30);                 // member | volunteer | test
            $table->unsignedBigInteger('entity_id');
            $table->enum('status', ['pending', 'sent', 'failed', 'skipped']);
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->string('last_error', 500)->nullable();
            $table->string('zoho_response_summary', 500)->nullable();
            $table->timestamp('next_attempt_at')->nullable()->index();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
            $table->unique(['entity', 'entity_id']);
            $table->index('status');
        });

        // Members whose data had reached Zoho and who then deleted their account: the email is kept ONLY until
        // an admin has deleted the lead in Zoho, then this row is deleted too (NDPA erasure).
        Schema::create('crm_deletion_requests', function (Blueprint $table) {
            $table->id();
            $table->string('entity', 30);
            $table->string('email', 191);
            $table->timestamp('requested_at')->useCurrent(); // explicit default: see consent_at above
            $table->timestamp('done_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('crm_deletion_requests');
        Schema::dropIfExists('crm_sync');
        Schema::dropIfExists('volunteer_applications');
    }
};
