<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tell One log (MB-10): a member records that they talked to a relative or friend about TBH One. Only the count, the
 * relationship ("Parent") and how (call, WhatsApp, visit). Never a name, a phone number or anyone's voting intention.
 * New table only; deleted with the member's account (cascade).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('tell_one_logs')) Schema::create('tell_one_logs', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $t->string('relationship', 30);
            $t->string('channel', 30);
            $t->unsignedSmallInteger('conversations');
            $t->date('talked_on');
            $t->timestamp('created_at')->nullable();
            $t->index(['user_id', 'talked_on']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tell_one_logs');
    }
};
