# GreenSense app

React Native-app (Expo) met drie tabbladen:

- **Overzicht:** laatste waarde en status per sensor.
- **Grafieken:** verloop over 1 uur, 24 uur of 7 dagen, met laagste, gemiddelde en hoogste waarde. Raak een grafiek aan om een meetpunt af te lezen.
- **Instellingen:** meldingen en het adres van het dashboard.

De app stuurt een melding als de grond te droog is.

```bash
npm install
npx expo start      # scan de QR-code met Expo Go
npm test
npm run typecheck
```

Vul in de app het adres van het dashboard in, bijvoorbeeld `http://192.168.4.1:8000`. Start je het dashboard op je eigen computer, gebruik dan `php artisan serve --host=0.0.0.0` en het IP-adres van die computer.

## Hoe de melding werkt

- App open: controle elke 10 seconden.
- App op de achtergrond: controle hooguit elke 15 minuten. Android en iOS bepalen zelf het moment; op iOS kan het veel langer duren.
- Per droge periode komt er één melding.

De telefoon maakt de melding zelf. Daardoor werkt het ook op het wifi-netwerk van de Raspberry Pi zonder internet, maar de telefoon moet het dashboard wel kunnen bereiken.
