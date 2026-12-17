# Kurs-Proxy einrichten (Cloudflare Worker)

Einmalig, dauert etwa fünf Minuten. Danach holt das Tool seine Kurse nicht mehr über
fremde Gratis-Proxys, die alle paar Monate verschwinden.

## Warum

Yahoo schickt keine CORS-Header, also darf die Seite die Kurse nicht direkt abrufen.
Dafür lief bisher eine Kette aus drei kostenlosen Proxys. Am **17.12.2026** waren alle
drei gleichzeitig tot — allorigins und thingproxy nicht mehr erreichbar, codetabs mit
HTTP 521. Aufgefallen ist es erst nach **drei Wochen**, weil das Tool die letzten
bekannten Kurse weiter anzeigt, ohne zu warnen. Sämtliche Zahlen waren in dieser Zeit
veraltet.

## Einrichten

1. [dash.cloudflare.com](https://dash.cloudflare.com) öffnen, anmelden
   (kostenloses Konto genügt, der Free-Plan erlaubt 100.000 Abrufe am Tag —
   ein Depot-Durchlauf kostet etwa 40).
2. Links **Compute (Workers)** → **Create** → **Start with Hello World!** → **Deploy**.
3. Beim neuen Worker auf **Edit code**. Den gesamten Inhalt von
   [`cloudflare-worker.js`](cloudflare-worker.js) hineinkopieren, alles Vorhandene
   ersetzen → **Deploy**.
4. Die Adresse oben notieren, etwa
   `https://kurs-proxy.markuskoelbl24.workers.dev`
5. Im Tool: **⚙ → Sync über GitHub → Feld „Eigener Proxy"** → genau diese Adresse
   eintragen, speichern.
6. **⟳ Kurse** drücken. Kommen Kurse, sitzt es.

Das Feld versteht die Adresse auch mit `?url={u}` dahinter — nötig ist das nicht,
die blanke Worker-Adresse reicht.

## Testen, ohne das Tool zu öffnen

```bash
curl -s "https://DEIN-WORKER.workers.dev/?url=https%3A%2F%2Fquery1.finance.yahoo.com%2Fv8%2Ffinance%2Fchart%2FSAP.DE%3Frange%3D1d%26interval%3D1d" | head -c 300
```

Kommt JSON mit `chartPreviousClose`, läuft er. Kommt `bad url`, wurde die
Ziel-Adresse nicht richtig kodiert — das ist in Ordnung, das Tool macht das
selbst korrekt.

## Was der Worker bewusst nicht tut

Er reicht **nur** Abrufe an `query1`/`query2.finance.yahoo.com` weiter. Alles andere
beantwortet er mit 403. Das ist kein Schmuck: Ein Proxy, der beliebige Adressen
weiterreicht, wird binnen Tagen von Fremden mitbenutzt und dann von Cloudflare
gesperrt — dann stünde man wieder ohne Kurse da.

Umgekehrt nimmt er Yahoo eine Hürde ab: Weist Yahoo ihn ab (401/403/429 — das kommt
bei Abrufen aus Rechenzentren vor, und Cloudflare ist eines), holt er sich einmal
Cookie und Crumb und fragt damit erneut.

Dass das aus Cloudflare heraus wirklich klappt, ist geprüft (17.12.2026): Ein Abruf,
der zwingend eine Yahoo-Sitzung braucht (`/v7/finance/quote`), kommt über die Fassung
ohne Rückfall mit **401** zurück, über diese hier mit **200** und echten Daten. Ein
schlichtes `fetch` als Worker reicht also nicht — das ist der Grund, diese Datei zu
nehmen und keine selbstgebaute Kurzfassung.

Ebenso ist die Liste der erlaubten Herkunfts-Adressen im Worker kurz gehalten
(GitHub Pages und localhost). Läuft das Tool einmal woanders, muss die Zeile dort
ergänzt werden.

## Wenn es doch mal klemmt

Die alten Gratis-Proxys bleiben als Rückfallebene im Tool. Der eigene Proxy wird
zuerst gefragt; erst wenn er nicht antwortet, geht es die Kette hinunter. Kommt
die Meldung „Proxy nicht erreichbar", steht in der Fehlermeldung, welcher Dienst
was geantwortet hat.

**Kurs-Alter im Blick behalten:** In der Positionsliste steht bei jedem Papier, wann
sein Kurs zuletzt geholt wurde. Stehen dort überall mehrere Tage, ist nicht der Markt
ruhig, sondern der Abruf kaputt.
