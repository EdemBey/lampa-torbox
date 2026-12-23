# Pinned by digest (multi-arch index of node:24-bookworm-slim): a rebuild gets the same base.
FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS base

# Downloads stay in this stage: only the two binaries reach the final image, not the archives.
FROM base AS tools
# wireproxy is a userspace WireGuard client: it gives the resolver a Cloudflare WARP exit
# without /dev/net/tun, which a container on this host does not have. curl-impersonate makes
# every HTTP request look like Chrome down to the TLS handshake (cfetch in alloha.mjs); Node's
# own fetch is recognised as a bot. ADD's checksum can't depend on the platform, so both
# architectures are fetched here and the build's own one is picked; this stage is discarded.
# No default: a default would override the platform BuildKit fills in.
ARG TARGETARCH
RUN case "$TARGETARCH" in amd64|arm64) ;; *) echo "unsupported architecture: $TARGETARCH (amd64 and arm64 only)" >&2; exit 1;; esac
ADD --checksum=sha256:e88c1d090740373fc606c1bafd81d9a5eadc642cce5667616e20e9d7a444f51c https://github.com/pufferffish/wireproxy/releases/download/v1.1.3/wireproxy_linux_amd64.tar.gz /tmp/wireproxy-amd64.tgz
ADD --checksum=sha256:370e00bd2167960d1ecd1c3c1439715bbaa94a0a110a2040468670c9af6021b6 https://github.com/pufferffish/wireproxy/releases/download/v1.1.3/wireproxy_linux_arm64.tar.gz /tmp/wireproxy-arm64.tgz
ADD --checksum=sha256:bc9bd2522fe1850dd54c0fff189c8dd606df3f222ab2a905f2dd255123c3f495 https://github.com/lexiforest/curl-impersonate/releases/download/v2.3.2/curl-impersonate-v2.3.2.x86_64-linux-gnu.tar.gz /tmp/curl-impersonate-amd64.tgz
ADD --checksum=sha256:35a351db883f5ce82945bd8280c727b08e27aa48594d4eb9e091d8c80e936d52 https://github.com/lexiforest/curl-impersonate/releases/download/v2.3.2/curl-impersonate-v2.3.2.aarch64-linux-gnu.tar.gz /tmp/curl-impersonate-arm64.tgz
RUN mkdir /out \
 && tar xzf /tmp/wireproxy-$TARGETARCH.tgz -C /out wireproxy \
 && tar xzf /tmp/curl-impersonate-$TARGETARCH.tgz -C /out curl-impersonate \
 && chmod 755 /out/*

# Web Lampa (yumata/lampa, GPL-2.0), pinned to one commit, with the plugin bundle next to it.
# Lampa loads ./plugins/modification.js on start; ours installs ultra.js from the same address.
# defaults.js (LampaX Mobile's first-start settings) runs in <head>, before Lampa reads them.
# personal.lampa: Lampa's own mark of a self-hosted copy (Personal.confirm): with it Lampa shows no CUB preroll ads.
FROM base AS lampa
ADD --checksum=sha256:74e8d41f75fd00525dcff8c95a616b9e497952307a26c1bfc79ab2f87a42cbaf https://codeload.github.com/yumata/lampa/tar.gz/a299315ae0c738e86c22c4b394dbddd7418cc699 /tmp/lampa.tgz
WORKDIR /src
COPY tools/build-ultra.mjs tools/
COPY plugin/ plugin/
RUN mkdir /lampa \
 && tar xzf /tmp/lampa.tgz -C /lampa --strip-components=1 \
 && rm -f /lampa/Dockerfile /lampa/.dockerignore \
 && node tools/build-ultra.mjs \
 && mv ultra.js /lampa/ultra.js \
 && mkdir -p /lampa/plugins \
 && : > /lampa/personal.lampa \
 && sed -i 's|</head>|<script src="./defaults.js"></script></head>|' /lampa/index.html \
 && grep -q 'defaults.js' /lampa/index.html
COPY server/lampa-modification.js /lampa/plugins/modification.js
COPY server/lampa-defaults.js /lampa/defaults.js

FROM base AS app
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=tools /out/ /usr/local/bin/

WORKDIR /app
COPY --from=lampa /lampa/ lampa/
# The build context is the repo root (see docker-compose.yml): ultra.js needs plugin/.
COPY server/alloha.mjs server/alloha-sign.mjs server/body.mjs server/turbo.mjs server/rezka.mjs server/torbox.mjs server/static.mjs server/torrserver.mjs server/smart.mjs server/yani.mjs server/warp-check.mjs ./
COPY --chmod=755 server/entrypoint.sh ./

# /data: what must outlive a restart (Turbo's approval); a named volume mounted there takes this owner.
RUN mkdir /data && chown node:node /data
# The image's own unprivileged user (uid 1000); nothing here needs root.
USER node
ENV PORT=8790 LAMPA_DIR=/app/lampa TURBO_STATE=/data/turbo.json ALLOHA_STATE=/data/alloha_token
EXPOSE 8790
# OPTIONS is answered before any route runs, so the probe touches no upstream.
HEALTHCHECK --interval=60s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT,{method:'OPTIONS'}).then(r=>process.exit(r.status===204?0:1),()=>process.exit(1))"]
CMD ["./entrypoint.sh"]

# GPU build (docker-compose.gpu.yml and docker-compose.nvidia.yml, start.sh): Debian's ffmpeg has VAAPI and NVENC, the static one below does not.
FROM app AS gpu
ARG TARGETARCH
USER root
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg mesa-va-drivers \
 && if [ "$TARGETARCH" = amd64 ]; then apt-get install -y --no-install-recommends intel-media-va-driver i965-va-driver; fi \
 && rm -rf /var/lib/apt/lists/*
USER node

# The default target: one static ffmpeg (libx264 included, no VAAPI; probing goes through TorrServer's /ffp).
# From a registry image, not a download: johnvansickle.com, the usual source, never finishes a download from inside a
# colima VM (seen 2026-12-17; Docker Desktop is a VM too), while registry pulls do. The digest is the multi-arch index (amd64+arm64).
FROM mwader/static-ffmpeg:7.0.2@sha256:d9b22f65c2049d73bf8ae556bb4c5c7d45e9fb85939d87951ed98f22b0f19105 AS ffmpeg

FROM app AS cpu
# ffprobe too: a TorBox link has no TorrServer /ffp to ask
COPY --from=ffmpeg /ffmpeg /ffprobe /usr/local/bin/
