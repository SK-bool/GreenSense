<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Zelfde tabellen als de oorspronkelijke GreenSense-database. Bestaat die al op de
 * Raspberry Pi, dan blijven de metingen staan en worden alleen de fouten hersteld.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('Sensor')) {
            Schema::create('Sensor', function (Blueprint $table) {
                $table->unsignedBigInteger('id')->primary();
                $table->string('metingType', 100)->nullable();
                $table->string('SIEenheid', 100)->nullable();
            });
        }

        if (! Schema::hasTable('Actuator')) {
            Schema::create('Actuator', function (Blueprint $table) {
                $table->id();
                $table->string('soort', 100);
                $table->string('fabrikant', 100);
                $table->string('serienummer', 100);
                $table->foreignId('sensor_id')->nullable()->constrained('Sensor');
            });
        }

        if (! Schema::hasTable('Meting')) {
            Schema::create('Meting', function (Blueprint $table) {
                $table->id();
                $table->decimal('meetwaarde', 8, 2);
                $table->dateTime('meetdatum')->useCurrent();
                $table->foreignId('sensor_id')->constrained('Sensor');
            });
        } else {
            // De waarde stond als tekst opgeslagen, waardoor sorteren en rekenen niet klopte.
            Schema::table('Meting', fn (Blueprint $table) => $table->decimal('meetwaarde', 8, 2)->nullable()->change());
        }
        Schema::table('Meting', fn (Blueprint $table) => $table->index(['sensor_id', 'meetdatum']));
        Schema::table('Meting', fn (Blueprint $table) => $table->index('meetdatum'));

        foreach ([[0, 'Temperatuur', '°C'], [1, 'Bodemvocht', '%'], [2, 'Licht', 'lux']] as [$id, $type, $unit]) {
            DB::table('Sensor')->updateOrInsert(['id' => $id], ['metingType' => $type, 'SIEenheid' => $unit]);
        }
        // Pomp en ventilator waren aan elkaars sensor gekoppeld.
        foreach (['Ventilator' => 0, 'Vloeistofpomp' => 1, 'Groeilamp' => 2] as $type => $sensor) {
            DB::table('Actuator')->updateOrInsert(['soort' => $type], fn (bool $exists) => $exists
                ? ['sensor_id' => $sensor]
                : ['sensor_id' => $sensor, 'fabrikant' => 'Onbekend', 'serienummer' => 'Onbekend']);
        }
    }

    public function down(): void
    {
        // Bewust leeg: terugdraaien zou de metingen van de broeikas verwijderen.
    }
};
