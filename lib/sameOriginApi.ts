// Same-origin API routing (2026-12-11).
//
// From Airtel (and other Indian ISPs) Cloudflare traffic is often routed to
// Europe -- we measured khabardarjeeling.in -> Paris (CDG) with 2-5 s TLS
// handshakes and regular 30 s timeouts. Pages moved off the Cloudflare proxy
// and load from Vercel in well under a second, but the Worker
// (api.khabardarjeeling.in for auth, khabar-worker.*.workers.dev for data)
// can only run on Cloudflare, so every browser call to it still took the slow
// road -- admin pages hung on their first /auth/me check.
//
// Fix: the browser calls khabardarjeeling.in/cf-auth/* and /cf-worker/*
// instead, and next.config.js rewrites those to the Worker. Vercel's servers
// reach Cloudflare quickly, so the user only ever talks to Vercel.
//
// Rather than edit ~60 files that build Worker URLs, this script (inlined in
// <head> by app/layout.tsx, so it runs before any React code) rewrites those
// URLs inside window.fetch. Left alone on purpose:
//   - /cdn/* (images and image uploads) and any request with a binary body
//     (FormData, Blob, ArrayBuffer, stream): big uploads should not pass
//     through Vercel's proxy, and <img> tags never go through fetch anyway.
//   - XMLHttpRequest (only the APK upload in app/admin/apps uses it).
//   - Server-side code (route handlers, server components): never runs this.
//
// The session cookie is now set on khabardarjeeling.in instead of
// api.khabardarjeeling.in, so everyone signs in once more after this ships.
// To undo: drop the <script> from app/layout.tsx (rewrites can stay).

export const AUTH_ORIGIN = 'https://api.khabardarjeeling.in';
export const WORKER_ORIGIN = 'https://khabar-worker.limbunowan1234.workers.dev';
export const AUTH_PROXY_PATH = '/cf-auth';
export const WORKER_PROXY_PATH = '/cf-worker';

export const sameOriginApiScript = `(function () {
  try {
    var orig = window.fetch;
    if (!orig || orig.__kdSameOrigin) return;
    var MAP = [
      [${JSON.stringify(AUTH_ORIGIN)}, ${JSON.stringify(AUTH_PROXY_PATH)}],
      [${JSON.stringify(WORKER_ORIGIN)}, ${JSON.stringify(WORKER_PROXY_PATH)}]
    ];
    function isBinary(b) {
      if (!b || typeof b !== 'object') return false;
      return (typeof FormData !== 'undefined' && b instanceof FormData) ||
        (typeof Blob !== 'undefined' && b instanceof Blob) ||
        (typeof ArrayBuffer !== 'undefined' && (b instanceof ArrayBuffer || ArrayBuffer.isView(b))) ||
        (typeof ReadableStream !== 'undefined' && b instanceof ReadableStream);
    }
    function route(url) {
      for (var i = 0; i < MAP.length; i++) {
        var from = MAP[i][0];
        if (url === from || url.indexOf(from + '/') === 0 || url.indexOf(from + '?') === 0) {
          var rest = url.slice(from.length);
          if (rest.indexOf('/cdn/') === 0) return null;
          return MAP[i][1] + rest;
        }
      }
      return null;
    }
    var patched = function (input, init) {
      try {
        var url = typeof input === 'string' ? input : (input instanceof URL ? input.href : null);
        if (url && !(init && isBinary(init.body))) {
          var to = route(url);
          if (to !== null) input = to;
        }
      } catch (e) {}
      return orig.call(window, input, init);
    };
    patched.__kdSameOrigin = true;
    window.fetch = patched;
  } catch (e) {}
})();`;
