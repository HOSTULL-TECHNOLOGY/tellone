<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Batches 1-3: role applications + 2FA codes, safeguarding cases, projects and the contributions ledger. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('role_assignments', function (Blueprint $t) {
            if (! Schema::hasColumn('role_assignments', 'scope_label')) $t->string('scope_label', 120)->nullable()->after('scope_id');
            if (! Schema::hasColumn('role_assignments', 'granted_by_id')) $t->unsignedBigInteger('granted_by_id')->nullable()->after('status');
            if (! Schema::hasColumn('role_assignments', 'status_reason')) $t->string('status_reason', 500)->nullable()->after('granted_by_id');
        });
        if (! Schema::hasTable('role_applications')) Schema::create('role_applications', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $t->string('role', 40);
            $t->foreignId('state_id')->nullable()->constrained('states');
            $t->foreignId('lga_id')->nullable()->constrained('lgas');
            $t->string('scope_label', 120)->nullable();
            $t->text('motivation');
            $t->text('experience')->nullable();
            $t->timestamp('conduct_accepted_at')->nullable();
            $t->timestamp('vetting_consent_at')->nullable();
            $t->enum('status', ['pending', 'approved', 'rejected', 'withdrawn'])->default('pending')->index();
            $t->foreignId('reviewed_by_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('reviewed_at')->nullable();
            $t->string('review_note', 1000)->nullable();
            $t->timestamps();
        });
        if (! Schema::hasTable('two_factor_codes')) Schema::create('two_factor_codes', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $t->string('code_hash', 64);
            $t->unsignedTinyInteger('attempts')->default(0);
            $t->timestamp('expires_at')->nullable();
            $t->timestamp('consumed_at')->nullable();
            $t->timestamp('created_at')->nullable();
        });
        if (! Schema::hasTable('safeguarding_incidents')) Schema::create('safeguarding_incidents', function (Blueprint $t) {
            $t->id();
            $t->string('reference', 12)->unique();
            $t->string('category', 30);
            $t->enum('severity', ['critical', 'high', 'low'])->index();
            $t->enum('status', ['new', 'triaged', 'investigating', 'escalated', 'resolved', 'closed'])->default('new')->index();
            $t->boolean('lead_only')->default(false);
            $t->text('description');
            $t->foreignId('state_id')->nullable()->constrained('states');
            $t->foreignId('lga_id')->nullable()->constrained('lgas');
            $t->date('occurred_on')->nullable();
            $t->text('people_involved')->nullable();
            $t->boolean('anonymous')->default(false);
            $t->foreignId('reporter_user_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('reporter_name', 120)->nullable();
            $t->string('reporter_email', 191)->nullable();
            $t->string('reporter_phone', 20)->nullable();
            $t->boolean('contact_ok')->default(false);
            $t->foreignId('assigned_to_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamp('due_at')->nullable()->index();
            $t->timestamp('first_response_at')->nullable();
            $t->timestamp('overdue_alerted_at')->nullable();
            $t->text('outcome')->nullable();
            $t->timestamps();
        });
        if (! Schema::hasTable('safeguarding_actions')) Schema::create('safeguarding_actions', function (Blueprint $t) {
            $t->id();
            $t->foreignId('incident_id')->constrained('safeguarding_incidents')->cascadeOnDelete();
            $t->unsignedBigInteger('actor_id')->nullable();
            $t->string('type', 20);
            $t->text('body')->nullable();
            $t->timestamp('created_at')->nullable();
        });
        if (! Schema::hasTable('safeguarding_contacts')) Schema::create('safeguarding_contacts', function (Blueprint $t) {
            $t->id();
            $t->enum('kind', ['police', 'medical', 'legal', 'other']);
            $t->string('name', 120);
            $t->string('phone', 40)->nullable();
            $t->string('email', 191)->nullable();
            $t->string('area', 120)->nullable();
            $t->string('notes', 500)->nullable();
            $t->timestamps();
        });
        if (! Schema::hasTable('projects')) Schema::create('projects', function (Blueprint $t) {
            $t->id();
            $t->string('slug', 170)->unique();
            $t->string('title', 150);
            $t->string('category', 30)->index();
            $t->string('summary', 300);
            $t->text('description');
            $t->foreignId('state_id')->nullable()->constrained('states');
            $t->foreignId('lga_id')->nullable()->constrained('lgas');
            $t->unsignedBigInteger('target_naira');
            $t->enum('status', ['draft', 'published', 'funded', 'delivering', 'delivered', 'closed'])->default('draft')->index();
            $t->timestamp('published_at')->nullable();
            $t->date('closes_on')->nullable();
            $t->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
        });
        if (! Schema::hasTable('project_updates')) Schema::create('project_updates', function (Blueprint $t) {
            $t->id();
            $t->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $t->enum('kind', ['update', 'proof']);
            $t->text('body');
            $t->unsignedBigInteger('created_by_id')->nullable();
            $t->timestamp('created_at')->nullable();
        });
        if (! Schema::hasTable('contributions')) Schema::create('contributions', function (Blueprint $t) {
            $t->id();
            $t->string('reference', 20)->unique();
            $t->foreignId('project_id')->constrained('projects');           // never cascade: the ledger is permanent
            $t->string('contributor_name', 150);                             // GR-4: always a named contributor
            $t->string('contributor_email', 191)->nullable()->index();
            $t->string('contributor_phone', 20)->nullable()->index();
            $t->unsignedBigInteger('amount_naira');
            $t->string('method', 20);
            $t->char('source_country', 2)->default('NG');
            $t->date('received_on')->index();
            $t->string('provider_ref', 80)->nullable()->unique();
            $t->string('notes', 1000)->nullable();
            $t->enum('status', ['received', 'held', 'cleared', 'rejected'])->index();
            $t->string('hold_reason', 30)->nullable();
            $t->unsignedBigInteger('recorded_by_id');
            $t->unsignedBigInteger('cleared_by_id')->nullable();
            $t->string('decision_note', 1000)->nullable();
            $t->timestamp('decided_at')->nullable();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['contributions', 'project_updates', 'projects', 'safeguarding_contacts', 'safeguarding_actions', 'safeguarding_incidents', 'two_factor_codes', 'role_applications'] as $t) Schema::dropIfExists($t);
    }
};
