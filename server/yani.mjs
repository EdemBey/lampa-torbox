// api.yani.tv for the browser: the site's WAF drops some networks (connect times out), and the helper
// reaches it through its own exit (WARP). Only GET, only this one host, only the path under /yani/.
export const YANI_API = 'https://old.yummyani.me/api'; // the same API as api.yani.tv under a domain its WAF is kinder about

// '/yani/search' + '?q=x' -> 'https://api.yani.tv/search?q=x', or null for anything else.
export function yaniTarget(pathname, search) {
  const m = /^\/yani(\/[A-Za-z0-9._~%-][A-Za-z0-9._~%\/-]*)$/.exec(pathname || '');
  if (!m || m[1].includes('..') || m[1].includes('//')) return null;
  // The query is passed on as it came; a newline or a space would end the URL.
  if (/[\s\\]/.test(search || '')) return null;
  return YANI_API + m[1] + (search || '');
}

// A body read chunk by chunk and stopped the moment it passes `cap` bytes (null then), never buffered whole first.
export async function readCapped(body, cap) {
  if (!body) return Buffer.alloc(0);
  const parts = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > cap) {
      body.cancel?.().catch(() => {});
      return null;
    }
    parts.push(Buffer.from(chunk));
  }
  return Buffer.concat(parts);
}
