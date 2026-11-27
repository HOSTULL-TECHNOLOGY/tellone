<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Consent (NDPA 2023), roles (every account starts as Member), Impact Points ledger, audit log (SH-14),
 * login attempts, and the switched-off SMS code tables. GUARDRAIL: nothing here records votes, PVCs or polling units.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('consents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->enum('purpose', ['membership', 'sms_whatsapp', 'ai_calls', 'photos']);
            $table->boolean('granted');
            $table->string('policy_version', 20);
            $table->timestamp('granted_at')->nullable();
            $table->timestamp('withdrawn_at')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->string('user_agent', 255)->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'purpose']);
        });

        Schema::create('role_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('role', 40);
            $table->string('scope_type', 20)->nullable();
            $table->unsignedBigInteger('scope_id')->nullable();
            $table->enum('status', ['pending', 'active', 'suspended', 'ended'])->default('active');
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'role', 'scope_type', 'scope_id']);
        });

        Schema::create('impact_point_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('action', 60);
            $table->integer('points');
            $table->unsignedBigInteger('verified_by_id')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['user_id', 'created_at']);
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('actor_user_id')->nullable()->index();
            $table->string('action', 60)->index();
            $table->string('subject_type', 40)->nullable();
            $table->unsignedBigInteger('subject_id')->nullable();
            $table->json('meta')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
            $table->index(['subject_type', 'subject_id']);
        });

        Schema::create('login_attempts', function (Blueprint $table) {
            $table->id();
            $table->string('email', 191)->index();
            $table->string('ip_address', 45)->nullable();
            $table->boolean('succeeded');
            $table->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('otp_codes', function (Blueprint $table) {
            $table->id();
            $table->string('phone', 20)->index();
            $table->enum('purpose', ['login', 'verify_phone']);
            $table->unsignedBigInteger('user_id')->nullable();
            $table->string('code_hash', 64);
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('expires_at')->nullable(); // nullable on purpose: avoids MySQL 5.7's automatic ON UPDATE CURRENT_TIMESTAMP
            $table->timestamp('consumed_at')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('sms_messages', function (Blueprint $table) {
            $table->id();
            $table->string('phone', 20)->index();
            $table->string('purpose', 30);
            $table->string('provider', 20);
            $table->string('status', 20);
            $table->string('provider_message_id', 64)->nullable();
            $table->string('error', 255)->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        foreach (['sms_messages', 'otp_codes', 'login_attempts', 'audit_logs', 'impact_point_entries', 'role_assignments', 'consents'] as $t) {
            Schema::dropIfExists($t);
        }
    }
};
