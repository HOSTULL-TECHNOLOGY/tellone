<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Content & media (National Command Centre): news articles and events, written and published by the National team.
 * New tables only. Every TIMESTAMP is nullable (the server runs with explicit_defaults_for_timestamp OFF); event
 * times are DATETIME in UTC.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('articles')) Schema::create('articles', function (Blueprint $t) {
            $t->id();
            $t->string('slug', 170)->unique();
            $t->string('title', 150);
            $t->string('summary', 300);
            $t->mediumText('body');
            $t->string('category', 30)->index();
            $t->string('author_name', 100);
            $t->text('sources')->nullable();
            $t->enum('status', ['draft', 'review', 'published', 'archived'])->default('draft')->index();
            $t->timestamp('published_at')->nullable()->index();
            $t->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $t->foreignId('updated_by_id')->nullable()->constrained('users')->nullOnDelete();
            $t->foreignId('published_by_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
        });
        if (! Schema::hasTable('events')) Schema::create('events', function (Blueprint $t) {
            $t->id();
            $t->string('slug', 170)->unique();
            $t->string('title', 150);
            $t->string('summary', 300);
            $t->text('description');
            $t->dateTime('starts_at')->index();
            $t->dateTime('ends_at')->nullable();
            $t->string('venue', 150)->nullable();
            $t->string('online_url', 300)->nullable();
            $t->foreignId('state_id')->nullable()->constrained('states');
            $t->foreignId('lga_id')->nullable()->constrained('lgas');
            $t->string('organiser', 120);
            $t->enum('status', ['draft', 'review', 'published', 'cancelled'])->default('draft')->index();
            $t->timestamp('published_at')->nullable();
            $t->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $t->foreignId('updated_by_id')->nullable()->constrained('users')->nullOnDelete();
            $t->foreignId('published_by_id')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('events');
        Schema::dropIfExists('articles');
    }
};
