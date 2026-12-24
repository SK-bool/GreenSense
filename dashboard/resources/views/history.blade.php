@extends('layout')
@section('title', 'Historie')

@section('content')
    <h1>Historie</h1>
    <form class="filters" method="get">
        <label>Sensor
            <select name="sensor">
                <option value="">Alle</option>
                @foreach (config('greensense.sensors') as $id => $sensor)
                    <option value="{{ $id }}" @selected(($filters['sensor'] ?? '') === (string) $id)>{{ $sensor['name'] }}</option>
                @endforeach
            </select>
        </label>
        <label>Van <input type="date" name="van" value="{{ $filters['van'] ?? '' }}"></label>
        <label>Tot en met <input type="date" name="tot" value="{{ $filters['tot'] ?? '' }}"></label>
        <button>Filteren</button>
    </form>

    <div class="card scroll">
        <table>
            <thead><tr><th>Datum</th><th>Sensor</th><th class="num">Waarde</th>@auth<th><span class="sr">Actie</span></th>@endauth</tr></thead>
            <tbody>
                @forelse ($metingen as $meting)
                    @php($sensor = config("greensense.sensors.{$meting->sensor_id}"))
                    <tr>
                        <td>{{ $meting->meetdatum->format('d-m-Y H:i:s') }}</td>
                        <td>{{ $sensor['name'] ?? 'Onbekend' }}</td>
                        <td class="num">{{ number_format($meting->meetwaarde, 2, ',', '.') }} {{ $sensor['unit'] ?? '' }}</td>
                        @auth
                            <td class="num">
                                <form method="post" action="{{ route('metingen.destroy', $meting) }}" onsubmit="return confirm('Deze meting verwijderen?')">
                                    @csrf @method('delete')
                                    <button class="link">Verwijderen</button>
                                </form>
                            </td>
                        @endauth
                    </tr>
                @empty
                    <tr><td colspan="4">Geen metingen gevonden.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
    <nav class="pages" aria-label="Pagina's">
        @if ($metingen->previousPageUrl()) <a href="{{ $metingen->previousPageUrl() }}">← Nieuwer</a> @endif
        @if ($metingen->nextPageUrl()) <a href="{{ $metingen->nextPageUrl() }}">Ouder →</a> @endif
    </nav>
@endsection
