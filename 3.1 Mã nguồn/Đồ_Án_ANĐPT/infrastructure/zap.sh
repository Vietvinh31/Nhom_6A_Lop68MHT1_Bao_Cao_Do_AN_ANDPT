#!/usr/bin/env sh
set -eu
# Run only against your own local ComNgon instance.
mkdir -p docs/zap
docker run --rm --add-host=host.docker.internal:host-gateway -v "$(pwd)/docs/zap:/zap/wrk:rw" ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t http://host.docker.internal:8080 -r baseline.html -J baseline.json
