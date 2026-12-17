// Prints the exit IP when the WARP tunnel really carries traffic, exits non-zero otherwise.
try {
  const trail = await fetch('https://www.cloudflare.com/cdn-cgi/trace', { signal: AbortSignal.timeout(5000) });
  const text = await trail.text();
  if (!/warp=(on|plus)/.test(text)) throw new Error('warp is off');
  console.log((text.match(/ip=([0-9.]+)/) || [])[1]);
} catch (e) {
  // A failing probe is normal while the tunnel restarts; it must not dump a stack into the logs.
  console.error('warp check:', e.message);
  process.exit(1);
}
