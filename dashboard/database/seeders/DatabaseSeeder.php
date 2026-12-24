<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** Maakt de beheerder aan, of werkt het wachtwoord bij. */
    public function run(): void
    {
        ['email' => $email, 'password' => $password] = config('greensense.admin');

        if (! $email || ! $password) {
            $this->command?->warn('Geen beheerder aangemaakt: vul ADMIN_EMAIL en ADMIN_PASSWORD in.');

            return;
        }
        User::updateOrCreate(['email' => $email], ['name' => 'Beheerder', 'password' => $password]);
    }
}
