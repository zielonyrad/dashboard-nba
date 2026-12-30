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
- Każdy rozegrany mecz ma polski opis (przebieg kwart, najlepsi zawodnicy,
  statystyki drużyn) generowany z danych ESPN w panelu box score, z linkiem
  do pełnego recap na ESPN; każdy przyszły mecz ma polską zapowiedź
  (bilanse, forma, bezpośrednie mecze sezonu, liderzy, kontuzje) pod
  przyciskiem „Zapowiedź meczu”. Teksty powstają w przeglądarce po kliknięciu.
- Loga drużyn pochodzą z CDN ESPN (wariant jasny i ciemny).
