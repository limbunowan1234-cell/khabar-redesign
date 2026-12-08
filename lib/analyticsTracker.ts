// Lightweight anonymous visitor tracking. Most readers aren't logged in, so
// MAU/DAU/session-time are computed from a persistent per-browser visitor id
// rather than the account userId (which would only capture authenticated
// users and badly undercount real traffic).
//
// Real-person filtering (client side — the server re-checks the request in
// app/api/analytics/track/route.ts):
//   1. Known crawlers / link-preview fetchers / automated browsers never send.
//   2. A view only counts once the page has been visible for MIN_VISIBLE_MS,
//      so prefetchers, preview renders and instant bounces don't count.
//   3. The same browser re-opening / refreshing the same article within
//      DEDUPE_WINDOW_MS counts once.
// The lifetime article `views` counter is incremented by the track route
// only after these checks pass, so it gets the same filtering.

const VISITOR_ID_KEY = 'kd_visitor_id';
const RECENT_VIEWS_KEY = 'kd_recent_views';
const MIN_VISIBLE_MS = 3000;
const DEDUPE_WINDOW_MS = 30 * 60 * 1000;

export const BOT_UA_PATTERN =
  /bot|crawl|spider|slurp|scrap|fetch|preview|headless|phantom|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|facebookexternalhit|facebookcatalog|whatsapp|telegram|twitterbot|linkedinbot|discord|skype|embedly|quora link|pinterest|bingpreview|google-inspectiontool|googleother|mediapartners|adsbot|apis-google|feedfetcher|curl|wget|python|java\/|go-http|node-fetch|axios|okhttp|libwww|httpclient/i;

export function isLikelyBotClient(): boolean {
  if (typeof navigator === 'undefined') return true;
  try {
    if ((navigator as any).webdriver) return true;
    const ua = navigator.userAgent || '';
    if (!ua || BOT_UA_PATTERN.test(ua)) return true;
  } catch {
    return true;
  }
  return false;
}

export function getVisitorId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let id = localStorage.getItem(VISITOR_ID_KEY);
    if (!id) {
      id = (crypto.randomUUID?.() || (Date.now().toString(36) + Math.random().toString(36).slice(2)));
      localStorage.setItem(VISITOR_ID_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

// Returns true if this article was already counted for this browser within
// the dedupe window; otherwise records it and returns false.
function alreadyCountedRecently(key: string): boolean {
  try {
    const now = Date.now();
    const raw = localStorage.getItem(RECENT_VIEWS_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    for (const k of Object.keys(map)) if (now - map[k] > DEDUPE_WINDOW_MS) delete map[k];
    if (map[key] && now - map[key] < DEDUPE_WINDOW_MS) return true;
    map[key] = now;
    localStorage.setItem(RECENT_VIEWS_KEY, JSON.stringify(map));
    return false;
  } catch {
    return false;
  }
}

// Resolves once the page has been visible for `ms` in total (pauses while
// the tab is hidden). Resolves false if the cancel signal fires first.
function waitForVisibleTime(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    let remaining = ms;
    let startedAt = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVis);
      signal?.removeEventListener('abort', onAbort);
    };
    const start = () => {
      startedAt = Date.now();
      timer = setTimeout(() => { cleanup(); resolve(true); }, remaining);
    };
    const pause = () => {
      if (timer) { clearTimeout(timer); timer = null; remaining -= Date.now() - startedAt; }
    };
    const onVis = () => (document.visibilityState === 'visible' ? start() : pause());
    const onAbort = () => { cleanup(); resolve(false); };

    if (signal?.aborted) return resolve(false);
    document.addEventListener('visibilitychange', onVis);
    signal?.addEventListener('abort', onAbort);
    if (document.visibilityState === 'visible') start();
  });
}

/**
 * Records a real-person article view.
 * @param articleId the /article/[id] route param (slug or id) — what analytics keys on
 * @param userId    logged-in account id, if any
 * @param docId     resolved article document id — used to bump the lifetime views counter
 * @param signal    abort when the reader navigates away before the view counts
 */
export async function trackPageView(articleId: string, userId?: string | null, docId?: string | null, signal?: AbortSignal) {
  if (typeof window === 'undefined' || isLikelyBotClient()) return;
  const visitorId = getVisitorId();
  if (!visitorId) return;

  const counted = await waitForVisibleTime(MIN_VISIBLE_MS, signal);
  if (!counted) return;
  if (alreadyCountedRecently(docId || articleId)) return;

  try {
    fetch('/api/analytics/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId, userId: userId || null, eventType: 'view', articleId, docId: docId || null }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
