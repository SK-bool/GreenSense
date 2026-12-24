@extends('layout')
@section('title', 'Inloggen')

@section('content')
    <form class="card login" method="post" action="{{ route('login') }}">
        @csrf
        <h1>Inloggen</h1>
        <p>Alleen de beheerder kan metingen verwijderen.</p>
        @error('email') <p class="error" role="alert">{{ $message }}</p> @enderror
        <label>E-mailadres <input type="email" name="email" value="{{ old('email') }}" autocomplete="username" required autofocus></label>
        <label>Wachtwoord <input type="password" name="password" autocomplete="current-password" required></label>
        <button>Inloggen</button>
    </form>
@endsection
