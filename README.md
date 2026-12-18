# Dashboard NBA

Statyczna strona z wynikami NBA, tabelą, sekcją Golden State Warriors,
liderami i statystykami. UI po polsku, godziny w czasie polskim.

- Wyniki, tabela i terminarz pobierane są na żywo w przeglądarce z ESPN,
  z wbudowaną migawką (`data.js`) jako zapasem.
- Sekcje migawkowe (liderzy, statystyki zaawansowane, rekordy sezonu,
  kontuzje, kanały TV PL/USA) odświeża poranne zadanie, wypychając nowy
  `data.js` do tego repozytorium; GitHub Pages publikuje automatycznie.
- Loga drużyn pochodzą z CDN ESPN (wariant jasny i ciemny).
