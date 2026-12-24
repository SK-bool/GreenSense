<!DOCTYPE html>
<html lang="nl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>@yield('title') · GreenSense</title>
    <link rel="stylesheet" href="{{ asset('css/app.css') }}">
</head>
<body>
    <header class="top">
        <div class="wrap">
            <a class="brand" href="{{ route('dashboard') }}">GreenSense</a>
            <nav>
                <a href="{{ route('dashboard') }}" @if (request()->routeIs('dashboard')) aria-current="page" @endif>Dashboard</a>
                <a href="{{ route('history') }}" @if (request()->routeIs('history')) aria-current="page" @endif>Historie</a>
                @auth
                    <form method="post" action="{{ route('logout') }}">@csrf <button class="link">Uitloggen</button></form>
                @else
                    <a href="{{ route('login') }}" @if (request()->routeIs('login')) aria-current="page" @endif>Inloggen</a>
                @endauth
            </nav>
        </div>
    </header>
    <main class="wrap">
        @if (config('greensense.demo'))
            <p class="notice">Demo met gesimuleerde metingen. Er is geen echte broeikas aangesloten.</p>
        @endif
        @if (session('message'))
            <p class="notice" role="status">{{ session('message') }}</p>
        @endif
        @yield('content')
    </main>
    @stack('scripts')
</body>
</html>
