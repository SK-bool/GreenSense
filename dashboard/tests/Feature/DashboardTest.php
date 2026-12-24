<?php

namespace Tests\Feature;

use App\Models\Meting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->freezeSecond();
        config(['greensense.demo' => false]);
    }

    private function meting(int $sensor, float $value, int $secondsAgo = 0): Meting
    {
        return Meting::create(['sensor_id' => $sensor, 'meetwaarde' => $value, 'meetdatum' => now()->subSeconds($secondsAgo)]);
    }

    public function test_sensor_ids_match_the_controller(): void
    {
        $this->meting(0, 21.5);
        $this->meting(1, 44);

        $this->getJson('/api/status')->assertOk()
            ->assertJsonPath('sensors.0.key', 'temperature')->assertJsonPath('sensors.0.value', 21.5)
            ->assertJsonPath('sensors.1.key', 'moisture')->assertJsonPath('sensors.1.value', 44);
        $this->assertSame([0, 1, 2], DB::table('Actuator')->orderBy('sensor_id')->pluck('sensor_id')->all());
        $this->assertEquals(1, DB::table('Actuator')->where('soort', 'Vloeistofpomp')->value('sensor_id'));
    }

    public function test_status_follows_the_thresholds(): void
    {
        $this->meting(0, 25.1);
        $this->meting(1, 29.9);
        $this->meting(2, 300);

        $this->getJson('/api/status')
            ->assertJsonPath('sensors.0.status', 'alert')
            ->assertJsonPath('sensors.1.status', 'alert')
            ->assertJsonPath('sensors.2.status', 'ok');
    }

    public function test_old_or_missing_measurements_are_offline_instead_of_an_alert(): void
    {
        $this->meting(1, 5, 121);

        $this->getJson('/api/status')
            ->assertJsonPath('sensors.0.status', 'offline')->assertJsonPath('sensors.0.value', null)
            ->assertJsonPath('sensors.1.status', 'offline');
    }

    public function test_series_averages_and_respects_the_range(): void
    {
        $this->travelTo(now()->startOfHour()->addSeconds(10));
        $this->meting(1, 40, 2);
        $this->meting(1, 50, 1);
        $this->meting(1, 99, 7200);

        $series = $this->getJson('/api/series?range=1u')->assertOk()->json('series.1');
        $this->assertCount(1, $series);
        $this->assertEquals(45, $series[0][1]);
        $this->getJson('/api/series?range=1u')
            ->assertJsonPath('stats.0', null)
            ->assertJsonPath('stats.1', ['min' => 40, 'avg' => 45, 'max' => 50]);
        $this->assertCount(2, $this->getJson('/api/series?range=24u')->json('series.1'));
        $this->getJson('/api/series?range=99')->assertUnprocessable();
    }

    public function test_history_filters_by_sensor_and_date(): void
    {
        $this->meting(0, 11.11);
        $this->meting(1, 22.22);
        $this->meting(0, 33.33, 3 * 86400);

        $today = now()->toDateString();
        $this->get("/historie?sensor=0&van=$today&tot=$today")->assertOk()
            ->assertSee('11,11')->assertDontSee('22,22')->assertDontSee('33,33');
        $this->get('/')->assertOk()->assertSee('Bodemvocht');
    }

    public function test_only_the_admin_can_delete(): void
    {
        $meting = $this->meting(0, 20);

        $this->delete("/metingen/{$meting->id}")->assertRedirect('/login');
        $this->assertModelExists($meting);
        $this->get('/historie')->assertDontSee('Verwijderen');

        $this->actingAs(User::factory()->create())->delete("/metingen/{$meting->id}")->assertRedirect();
        $this->assertModelMissing($meting);
    }

    public function test_seeded_admin_can_log_in(): void
    {
        config(['greensense.admin' => ['email' => 'admin@example.com', 'password' => 'geheim-wachtwoord']]);
        $this->seed();

        $this->post('/login', ['email' => 'admin@example.com', 'password' => 'fout'])->assertSessionHasErrors('email');
        $this->assertGuest();
        $this->post('/login', ['email' => 'admin@example.com', 'password' => 'geheim-wachtwoord'])->assertRedirect('/historie');
        $this->assertAuthenticated();
        $this->post('/logout');
        $this->assertGuest();
    }

    public function test_demo_mode_fills_once_and_keeps_every_sensor_online(): void
    {
        config(['greensense.demo' => true]);

        $this->get('/')->assertOk()->assertSee('gesimuleerde metingen');
        $count = Meting::count();
        $this->assertGreaterThan(3000, $count);
        $statuses = array_column($this->getJson('/api/status')->json('sensors'), 'status');
        $this->assertNotContains('offline', $statuses);
        $this->assertSame($count, Meting::count());

        $this->travel(5)->minutes();
        $this->getJson('/api/status');
        $this->assertNotContains('offline', array_column($this->getJson('/api/status')->json('sensors'), 'status'));
    }

    public function test_without_demo_mode_nothing_is_simulated(): void
    {
        $this->get('/')->assertOk();
        $this->assertSame(0, Meting::count());
    }
}
