# Dashboard NBA

Statyczna strona z wynikami NBA, tabelą, sekcją Golden State Warriors,
liderami i statystykami. UI po polsku, godziny w czasie polskim.

- Wyniki, tabela, terminarz, liderzy sezonu, statystyki zaawansowane drużyn,
  statystyki graczy Warriors, kontuzje, występy nocy i kanały TV USA pobierane
  są na żywo w przeglądarce z ESPN, z wbudowaną migawką (`data.js`) jako
  zapasem przy błędzie pobrania.
- W migawce zostają tylko rekordy sezonu i kanały TV PL; odświeża je poranne
  zadanie, wypychając nowy `data.js` do tego repozytorium; GitHub Pages
  publikuje automatycznie.
- Każdy rozegrany mecz ma przyciski „Opis”, „Boxscore” i „Skrót meczu”
  (kliknięcie kafelka otwiera opis). Opis to polski tekst generowany z danych
  ESPN (przebieg kwart, najlepsi zawodnicy, statystyki drużyn) z linkiem do
  pełnego recap na ESPN; skrót to wideo „Game Highlights” z ESPN (HLS/mp4
  z CDN ESPN) odtwarzane na stronie, a gdy ESPN nie opublikował skrótu —
  komunikat z linkami do YouTube i ESPN. Każdy przyszły mecz ma polską zapowiedź
  (bilanse, forma, bezpośrednie mecze sezonu, liderzy, kontuzje) pod
  przyciskiem „Zapowiedź meczu”. Teksty powstają w przeglądarce po kliknięciu.
- Loga drużyn i logo NBA pochodzą z CDN ESPN (wariant jasny i ciemny).
- Tło strony to stały motyw NBA: linie boiska z pomalowanymi polami,
  duże logo NBA jako znak wodny w kole środkowym, poświaty granat/czerwień,
  szwy piłki w rogu i odcień parkietu (jasny) albo głęboka arena (ciemny);
  karty pozostają nieprzezroczyste, żeby tabele czytało się bez zmian.
  Logo NBA jest też w nagłówku i jako favicon.
