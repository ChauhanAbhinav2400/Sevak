#!/bin/sh
set -eu
: "${BROKER_PASSWORD:?BROKER_PASSWORD is required}"
export RABBITMQ_DEFAULT_USER=sevak
export RABBITMQ_DEFAULT_PASS="$BROKER_PASSWORD"
exec /usr/local/bin/docker-entrypoint.sh "$@"
