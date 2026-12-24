# GreenSense dashboard

Laravel-dashboard met live waarden, grafieken, historie en een kleine API voor de app.

```bash
composer run setup       # installeert alles en maakt .env en de database
php artisan serve        # http://localhost:8000
php artisan test
```

Standaard draait het in **demomodus** met gesimuleerde metingen in SQLite. Voor een echte broeikas zet je in `.env` `GREENSENSE_DEMO=false` en vul je de MariaDB-gegevens in. Daarna: `php artisan migrate`.

Vul `ADMIN_EMAIL` en `ADMIN_PASSWORD` in en voer `php artisan db:seed` uit om metingen te kunnen verwijderen.

| Route | Doel |
|---|---|
| `GET /api/status` | Laatste waarde en status per sensor |
| `GET /api/series?range=1u\|24u\|7d` | Meetpunten voor de grafieken, met minimum, gemiddelde en maximum |
