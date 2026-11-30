/*
 * Calcurio service worker.
 *
 * Deliberately small: it is a thin pass-through that lets the browser do its
 * normal thing, adding only (a) an offline-capable app shell, (b) a single
 * runtime cache capped at the most recent MAX_ENTRIES responses, and (c) a
 * `<name>-__latest__.js` alias resolved from the cache. Navigations are
 * network-first so a deploy is picked up immediately; hashed build assets are
 * cache-first because their names change whenever their content does.
 * Guidebook markdown is also network-first because its filename stays stable.
 * The `__latest__` alias never exists on the server and is never fetched: the
 * app only asks for it after a hashed category chunk failed to load, so it is
 * answered from whatever the cache already holds (or not at all).
 *
 * The file is written to the site root (not bundled) so its scope covers the
 * whole app, including a GitHub Pages project sub-path.
 */

const VERSION = 'v1';
const SHELL_CACHE = `calcurio-shell-${VERSION}`;
const RUNTIME_CACHE = `calcurio-runtime-${VERSION}`;
const MAX_ENTRIES = 300;

/** App shell, relative to the service worker's own location. */
const SHELL = [
  '',
  'index.html',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

const base = new URL('./', self.location);
const shellUrls = SHELL.map((path) => new URL(path, base).href);

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(shellUrls);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, RUNTIME_CACHE]);
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => !keep.has(name))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

/** Drop the oldest entries (cache.keys() is in insertion order) past the cap. */
async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i += 1) {
    await cache.delete(keys[i]);
  }
}

/** Network first, falling back to the cached shell when offline. */
async function navigationResponse(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      return response;
    }
  } catch {
    // Offline: use the cached shell below.
  }
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) {
    return cached;
  }
  const shell = await caches.match(new URL('index.html', base).href);
  return shell ?? Response.error();
}

/** Cache first, filling the cache on a miss; the browser caches nothing here. */
async function assetResponse(request) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') {
    const cache = await caches.open(RUNTIME_CACHE);
    await cache.put(request, response.clone());
    await trim(cache);
  }
  return response;
}

/**
 * Guidebook markdown is not content-hashed, so prefer the network and fall
 * back to the cached copy when offline. Images beside it stay cache-first.
 */
async function guidebookResponse(request) {
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(RUNTIME_CACHE);
      await cache.put(request, response.clone());
      await trim(cache);
    }
    return response;
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true });
    return cached ?? Response.error();
  }
}

/** Marker suffix used by the app to ask for a category chunk by name only. */
const LATEST_SUFFIX = '-__latest__.js';

/**
 * Category name for a `<name>-__latest__.js` request, or null for any other
 * URL. Category ids only use lowercase letters, digits, and hyphens, so the
 * double-underscore suffix cannot collide with a real chunk name.
 */
function latestName(url) {
  if (!url.pathname.endsWith(LATEST_SUFFIX)) {
    return null;
  }
  const file = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
  const name = file.slice(0, -LATEST_SUFFIX.length);
  return name === '' ? null : name;
}

/**
 * Cache-only answer for a `<name>-__latest__.js` request: brute-force scan the
 * runtime cache for the newest `<name>-<hash>.js` in the same directory and
 * serve that. `cache.keys()` is in insertion order, so the last match is the
 * chunk cached most recently. There is no network fallback: the alias is not
 * deployed, and a miss simply fails the retried import.
 */
async function latestAssetResponse(request, name) {
  const requestUrl = new URL(request.url);
  const directory = requestUrl.pathname.slice(
    0,
    requestUrl.pathname.lastIndexOf('/') + 1,
  );
  const cache = await caches.open(RUNTIME_CACHE);
  const keys = await cache.keys();
  let newest = null;
  for (const key of keys) {
    const keyUrl = new URL(key.url);
    if (keyUrl.origin !== requestUrl.origin) {
      continue;
    }
    if (!keyUrl.pathname.startsWith(directory)) {
      continue;
    }
    const file = keyUrl.pathname.slice(directory.length);
    if (!file.endsWith('.js') || file.endsWith(LATEST_SUFFIX)) {
      continue;
    }
    if (file.startsWith(`${name}-`)) {
      newest = key;
    }
  }
  if (newest === null) {
    return Response.error();
  }
  return (await cache.match(newest)) ?? Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }
  const latest = latestName(url);
  if (latest !== null) {
    event.respondWith(latestAssetResponse(request, latest));
    return;
  }
  const isGuidebookSource =
    url.pathname.includes('/guidebooks/') && url.pathname.endsWith('.md');
  event.respondWith(
    request.mode === 'navigate'
      ? navigationResponse(request)
      : isGuidebookSource
        ? guidebookResponse(request)
        : assetResponse(request),
  );
});
