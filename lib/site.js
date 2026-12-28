// The site's public base URL, without a trailing slash. Used for Paystack's
// return address, email links, sitemap and social previews.
// Order: your NEXT_PUBLIC_SITE_URL → Vercel's production domain → this deployment → localhost.
//
// A local address (localhost, 127.0.0.1, 192.168.x.x …) in NEXT_PUBLIC_SITE_URL is
// ignored when running on Vercel — it's usually a value copied over from .env.local,
// and it would send paying customers back to a page that doesn't exist for them.

const LOCAL = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/i;

function normalise(value) {
  let v = String(value || "").trim().replace(/^['"]|['"]$/g, "").replace(/\/+$/, "");
  if (!v) return "";
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    return u.origin;
  } catch {
    return "";
  }
}

const isLocal = (origin) => {
  try {
    return LOCAL.test(new URL(origin).hostname);
  } catch {
    return true;
  }
};

const onVercel = () => Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

/** NEXT_PUBLIC_SITE_URL, if it's usable here. */
function configuredUrl() {
  const explicit = normalise(process.env.NEXT_PUBLIC_SITE_URL);
  if (!explicit) return "";
  if (onVercel() && isLocal(explicit)) {
    if (!configuredUrl.warned) {
      configuredUrl.warned = true;
      console.warn(
        `[site] Ignoring NEXT_PUBLIC_SITE_URL=${explicit} on Vercel — set it to your live address (or delete it) in Vercel → Settings → Environment Variables, then redeploy.`,
      );
    }
    return "";
  }
  return explicit;
}

export function siteUrl() {
  const explicit = configuredUrl();
  if (explicit) return explicit;
  const prod = normalise(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  if (prod) return prod;
  const deployment = normalise(process.env.VERCEL_URL);
  if (deployment) return deployment;
  return "http://localhost:3000";
}

/**
 * Base URL for links that send *this* visitor back to the site (Paystack's return
 * address). Uses NEXT_PUBLIC_SITE_URL when it's a real address, otherwise the
 * address the customer is actually browsing on.
 */
export function returnUrl(request) {
  const explicit = configuredUrl();
  if (explicit) return explicit;
  const h = request.headers;
  const host = (h.get("x-forwarded-host") || h.get("host") || "").split(",")[0].trim();
  if (host) {
    const proto = (h.get("x-forwarded-proto") || "").split(",")[0].trim() || (LOCAL.test(host) ? "http" : "https");
    const origin = normalise(`${proto}://${host}`);
    if (origin) return origin;
  }
  return new URL(request.url).origin;
}
