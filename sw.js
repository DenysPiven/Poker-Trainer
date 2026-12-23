const CACHE = "poker-trainer-v1";
const FILES = [
  "./", "css/styles.css", "manifest.webmanifest", "icons/icon-192.png",
  "js/app.js", "js/chart.js", "js/spot.js", "js/storage.js", "js/strings.js", "js/trainer.js",
  ...["fira-400", "fira-700", "fira-condensed"].flatMap((font) => [`fonts/${font}-cyrillic.woff2`, `fonts/${font}-latin.woff2`]),
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
});

// Network first, so updates arrive right away; the cache is for offline use.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request, copy)));
        }
        return response;
      })
      .catch(async () => (await caches.match(event.request)) ?? Response.error()),
  );
});
