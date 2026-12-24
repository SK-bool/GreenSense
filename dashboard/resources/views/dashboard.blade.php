@extends('layout')
@section('title', 'Dashboard')

@section('content')
    <h1>Broeikas</h1>
    <section class="tiles" aria-label="Actuele waarden">
        @foreach ($sensors as $sensor)
            <article class="tile" data-sensor="{{ $sensor['id'] }}" data-status="{{ $sensor['status'] }}">
                <h2>{{ $sensor['name'] }}</h2>
                <p class="value"><span data-value>{{ $sensor['value'] === null ? '–' : number_format($sensor['value'], 1, ',', '.') }}</span> <small>{{ $sensor['unit'] }}</small></p>
                <p class="status"><span class="icon" aria-hidden="true"></span> <span data-status-text>{{ $sensor['status_text'] }}</span></p>
            </article>
        @endforeach
    </section>

    <div class="row">
        <h2>Verloop</h2>
        <div class="ranges" role="group" aria-label="Periode">
            @foreach ($ranges as $range)
                <button type="button" data-range="{{ $range }}" aria-pressed="{{ $range === '24u' ? 'true' : 'false' }}">{{ $range }}</button>
            @endforeach
        </div>
    </div>
    <p class="notice" id="error" role="alert" hidden>Metingen ophalen lukt niet. Nieuwe poging volgt vanzelf.</p>

    @foreach ($sensors as $sensor)
        <section class="card">
            <h3>{{ $sensor['name'] }} <small>({{ $sensor['unit'] }}) · stippellijn: drempel {{ number_format($sensor['threshold'], 0, ',', '.') }} {{ $sensor['unit'] }}</small></h3>
            <div class="plot">
                <canvas id="chart-{{ $sensor['id'] }}" role="img" aria-label="Verloop van {{ strtolower($sensor['name']) }}. De losse waarden staan op de pagina Historie."></canvas>
                <p class="empty" hidden>Geen metingen in deze periode</p>
            </div>
        </section>
    @endforeach
@endsection

@push('scripts')
    <script id="config" type="application/json">{!! json_encode(['sensors' => $sensors, 'statusUrl' => route('api.status', absolute: false), 'seriesUrl' => route('api.series', absolute: false)], JSON_HEX_TAG | JSON_THROW_ON_ERROR) !!}</script>
    <script src="{{ asset('vendor/chart.umd.js') }}"></script>
    <script src="{{ asset('js/dashboard.js') }}"></script>
@endpush
