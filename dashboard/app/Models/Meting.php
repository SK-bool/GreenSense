<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/** De controller op de Raspberry Pi schrijft in deze tabel, vandaar de Nederlandse kolomnamen. */
#[Fillable(['sensor_id', 'meetwaarde', 'meetdatum'])]
class Meting extends Model
{
    protected $table = 'Meting';

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'sensor_id' => 'integer',
            'meetwaarde' => 'float',
            'meetdatum' => 'datetime',
        ];
    }
}
