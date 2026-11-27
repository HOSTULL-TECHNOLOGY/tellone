<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Members. GUARDRAIL (PRD GR-1): no column anywhere stores voting intention, a PVC number, a polling unit or how
 * anyone voted. Phone is optional, unverified unless confirmed by SMS code, and not unique.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('first_name', 60);
            $table->string('last_name', 60);
            $table->string('email', 191)->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->string('phone', 20)->nullable()->index();
            $table->timestamp('phone_verified_at')->nullable();
            $table->enum('language', ['en', 'pcm', 'yo', 'ha', 'ig'])->default('en');
            $table->string('country', 80)->default('Nigeria');
            $table->foreignId('state_id')->nullable()->constrained('states')->restrictOnDelete();
            $table->foreignId('lga_id')->nullable()->constrained('lgas')->restrictOnDelete();
            $table->string('ward', 120)->nullable();
            $table->enum('first_action', ['tell', 'bring', 'help'])->nullable();
            $table->char('referral_code', 8)->unique();
            $table->foreignId('referred_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('adult_confirmed_at')->nullable();
            $table->timestamp('terms_accepted_at')->nullable();
            $table->string('privacy_version', 20)->nullable();
            $table->timestamp('last_login_at')->nullable();
            $table->rememberToken();
            $table->timestamps();
            $table->index('created_at');
        });

        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email', 191)->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });

        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sessions');
        Schema::dropIfExists('password_reset_tokens');
        Schema::dropIfExists('users');
    }
};
