# Upstream

Two of our plugins are forks. The pristine upstream copies are intentionally **not** kept in this repository; the
commit each of ours was last merged from is written here instead.

| Our file | Upstream (file of the same name on `main`) | Forked | Merged up to (base) |
|---|---|---|---|
| `plugin/torbox-lampa-plugin.js` | https://github.com/slonce70/addon_lampa_torbox | 2026-11-04 | `0175fe1af487` (51.2.14) |
| `plugin/online_mod.js` | https://github.com/nb557/plugins | 2026-11-08 | `ded0be7d6b17` |

`ded0be7d6b17` (CDNVideoHub, 2026-12-06) was brought in by hand, following the native app, not by a merge.

The first change to `online_mod.js` was the `narutobased` balancer (`Balancers` entry + module). It uses
`https://anime.home.kopenkin.tech/api/*` and the site's `/api/lampa/play/<slug>?language=...` endpoint.

## Updating from upstream

Our copies have thousands of our own lines, so never overwrite them with a fresh file: merge three ways, on a branch.
`upstream/` is git-ignored. Shown for `online_mod.js`; for the other plugin change the first three lines.

```bash
repo=nb557/plugins
file=online_mod.js
base=ded0be7d6b17   # from the table above

mkdir -p upstream
raw=https://raw.githubusercontent.com/$repo
# tr: nb557 ships CRLF, our copy is LF, and a merge compares whole lines
curl -fsS "$raw/$base/$file" | tr -d '\r' > upstream/base.js
curl -fsS "$raw/main/$file" | tr -d '\r' > upstream/new.js

# what the author changed since our base: read it first, it is someone else's code
diff -u upstream/base.js upstream/new.js

# put those changes into our copy: ours, base, theirs
git merge-file plugin/$file upstream/base.js upstream/new.js
```

Where both sides changed the same lines, `git merge-file` leaves `<<<<<<<` markers in the plugin: resolve them by hand.
Then run the tests (`for f in tools/*.test.mjs server/*.test.mjs; do node "$f" || break; done`), put the new upstream
commit into the table and commit both files together.
