FROM node:22.23.1-bookworm-slim AS node-runtime

FROM docker.io/clamav/clamav:1.5.5_base-debian13-slim@sha256:ef1f3c00021476174e1218ee50b19b5b5c958296525d5e63fc053c9381fff0da

USER root
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY --chown=clamav:clamav infra/clamav/scanner-entrypoint.mjs /usr/local/bin/aelpg-scanner-entrypoint.mjs

ENV CLAMAV_NO_MILTERD=true \
    CLAMD_STARTUP_TIMEOUT=900
EXPOSE 3310 8080
USER clamav
ENTRYPOINT ["/usr/local/bin/node", "/usr/local/bin/aelpg-scanner-entrypoint.mjs"]
