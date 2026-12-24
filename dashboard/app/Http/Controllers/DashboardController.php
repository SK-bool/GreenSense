<?php

namespace App\Http\Controllers;

use App\Models\Meting;
use App\Services\SensorOverview;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\View\View;

class DashboardController extends Controller
{
    public function __construct(private SensorOverview $overview) {}

    public function index(): View
    {
        return view('dashboard', [
            'sensors' => $this->overview->current(),
            'ranges' => array_keys(SensorOverview::RANGES),
        ]);
    }

    /** Gebruikt door de React Native-app en voor de live waarden op het dashboard. */
    public function status(): JsonResponse
    {
        return response()->json(['sensors' => $this->overview->current()]);
    }

    public function series(Request $request): JsonResponse
    {
        $range = $request->validate([
            'range' => ['required', Rule::in(array_keys(SensorOverview::RANGES))],
        ])['range'];

        return response()->json($this->overview->series($range));
    }

    public function history(Request $request): View
    {
        $filters = $request->validate([
            'sensor' => ['nullable', Rule::in(array_keys(config('greensense.sensors')))],
            'van' => ['nullable', 'date_format:Y-m-d'],
            'tot' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:van'],
        ]);

        $metingen = Meting::query()
            ->when(isset($filters['sensor']), fn ($q) => $q->where('sensor_id', $filters['sensor']))
            ->when($filters['van'] ?? null, fn ($q, $date) => $q->where('meetdatum', '>=', "$date 00:00:00"))
            ->when($filters['tot'] ?? null, fn ($q, $date) => $q->where('meetdatum', '<=', "$date 23:59:59"))
            ->latest('meetdatum')->latest('id')
            ->simplePaginate(25)->withQueryString();

        return view('history', ['metingen' => $metingen, 'filters' => $filters]);
    }

    public function destroy(Meting $meting): RedirectResponse
    {
        $meting->delete();

        return back()->with('message', 'Meting verwijderd.');
    }
}
