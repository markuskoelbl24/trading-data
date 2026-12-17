/* Kurs-Proxy für trading-data — Cloudflare Worker.
 *
 * Warum es den gibt: Yahoo schickt keine CORS-Header, also kann die Seite die Kurse
 * nicht direkt holen. Die kostenlosen Gratis-Proxys, die das übernommen haben, sterben
 * regelmäßig weg — allorigins, codetabs und thingproxy waren am 17.12.2026 alle drei
 * tot, drei Wochen lang unbemerkt. Dieser Worker ersetzt sie dauerhaft.
 *
 * Bewusst eng geschnitten: Er reicht ausschließlich Yahoo-Finance-Abrufe weiter.
 * Ein offener Proxy wird binnen Tagen von Fremden benutzt und dann von Cloudflare
 * gesperrt — dann stünde man wieder ohne Kurse da.
 *
 * Einrichten: siehe kurs-proxy.md
 */

const ZIEL_HOSTS = new Set([
  "query1.finance.yahoo.com",
  "query2.finance.yahoo.com",
]);

/* Woher die Seite den Worker rufen darf. Weitere Einträge nur ergänzen, wenn das
 * Tool wirklich von dort läuft — jede Zeile hier öffnet den Proxy ein Stück weiter. */
const ERLAUBTE_ORIGINS = [
  "https://markuskoelbl24.github.io",
  "http://127.0.0.1",
  "http://localhost",
];

function corsKopf(origin) {
  const erlaubt = ERLAUBTE_ORIGINS.some(
    (o) => origin === o || origin.startsWith(o + ":")
  );
  return {
    // Unbekannte Herkunft bekommt die Hauptadresse zurück: der Browser lehnt dann ab,
    // ohne dass der Worker eine Fehlerseite bauen muss.
    "Access-Control-Allow-Origin": erlaubt ? origin : ERLAUBTE_ORIGINS[0],
    "Access-Control-Allow-Methods": "GET,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

export default {
  async fetch(request) {
    const kopf = corsKopf(request.headers.get("Origin") || "");

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: kopf });
    }
    if (request.method !== "GET") {
      return new Response("nur GET", { status: 405, headers: kopf });
    }

    const ziel = new URL(request.url).searchParams.get("url");
    if (!ziel) {
      return new Response("Parameter url fehlt", { status: 400, headers: kopf });
    }

    let z;
    try {
      z = new URL(ziel);
    } catch {
      return new Response("url unlesbar", { status: 400, headers: kopf });
    }
    if (z.protocol !== "https:" || !ZIEL_HOSTS.has(z.hostname)) {
      return new Response("nur Yahoo Finance erlaubt", { status: 403, headers: kopf });
    }

    let antwort;
    try {
      antwort = await fetch(z.toString(), {
        headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
        // Yahoo drosselt bei vielen Abrufen hintereinander (HTTP 429). 60 Sekunden
        // Zwischenspeicher reichen: ein Depot-Durchlauf fragt jedes Symbol einmal,
        // ein zweiter Klick kurz danach kostet Yahoo dann nichts mehr.
        cf: { cacheTtl: 60, cacheEverything: true },
      });
    } catch (e) {
      return new Response("Yahoo nicht erreichbar: " + e, { status: 502, headers: kopf });
    }

    return new Response(antwort.body, {
      status: antwort.status,
      headers: {
        ...kopf,
        "Content-Type": antwort.headers.get("Content-Type") || "application/json",
      },
    });
  },
};
