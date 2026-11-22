<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignUlid('node_id')->unique()->constrained('nodes')->cascadeOnDelete();
            $table->string('name');
            $table->string('slug', 40)->unique();
            $table->boolean('published')->default(false);
            $table->boolean('spa')->default(true);
            $table->string('entry_dir')->nullable();
            $table->unsignedInteger('views')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
        });

        Schema::table('upload_sessions', function (Blueprint $table) {
            $table->boolean('replace')->default(false);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('upload_sessions', function (Blueprint $table) {
            $table->dropColumn('replace');
        });

        Schema::dropIfExists('projects');
    }
};
