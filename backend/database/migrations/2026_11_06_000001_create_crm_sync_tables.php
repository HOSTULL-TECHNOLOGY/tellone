<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Zoho CRM sync log and deletion requests (members only). Safe whether or not an earlier version of these tables
 * exists (the 4 Nov update created the same two tables; it may or may not have been rolled back).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('crm_sync')) {
            Schema::create('crm_sync', function (Blueprint $table) {
                $table->id();
                $table->string('entity', 30);                 // member | test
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
        }
        if (! Schema::hasTable('crm_deletion_requests')) {
            // The email is kept ONLY until an admin has deleted the lead in Zoho; then the row is deleted too.
            Schema::create('crm_deletion_requests', function (Blueprint $table) {
                $table->id();
                $table->string('entity', 30);
                $table->string('email', 191);
                $table->string('member_ref', 20)->nullable(); // Member ID as sent to Zoho, e.g. TBH-0000123
                // Explicit default: with explicit_defaults_for_timestamp OFF, a bare TIMESTAMP NOT NULL becomes
                // ON UPDATE CURRENT_TIMESTAMP and marking the request done would rewrite when it was requested.
                $table->timestamp('requested_at')->useCurrent();
                $table->timestamp('done_at')->nullable();
            });
        } elseif (! Schema::hasColumn('crm_deletion_requests', 'member_ref')) {
            // table left over from the 4 Nov update: add the new column
            Schema::table('crm_deletion_requests', fn (Blueprint $table) => $table->string('member_ref', 20)->nullable()->after('email'));
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('crm_deletion_requests');
        Schema::dropIfExists('crm_sync');
    }
};
