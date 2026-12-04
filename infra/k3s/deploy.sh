#!/usr/bin/env bash
set -euo pipefail

mode=${1:-}
case "$mode" in
    lint|render|apply) ;;
    *)
        printf 'Usage: %s lint|render|apply\n' "$0" >&2
        exit 2
        ;;
esac

chart="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/chart"
namespace="${KUBE_NAMESPACE:-wagerweave}"
values=(
    --set-string "images.prefix=${IMAGE_PREFIX:?Set IMAGE_PREFIX to the image repository prefix}"
    --set-string "images.tag=${IMAGE_TAG:?Set IMAGE_TAG to the application image tag}"
    --set-string "images.pullSecret=${IMAGE_PULL_SECRET:-}"
    --set-string "ingress.className=${INGRESS_CLASS:-traefik}"
    --set-string "ingress.landingHost=${LANDING_HOST:?Set LANDING_HOST to the landing hostname}"
    --set-string "ingress.gamesHost=${GAMES_HOST:?Set GAMES_HOST to the game client hostname}"
    --set-string "ingress.backofficeHost=${BACKOFFICE_HOST:?Set BACKOFFICE_HOST to the Backoffice hostname}"
    --set-string "ingress.tlsSecret=${INGRESS_TLS_SECRET:-}"
    --set-string "ingress.clusterIssuer=${CERT_MANAGER_CLUSTER_ISSUER:-}"
    --set-string "existingSecret=${APP_SECRET_NAME:-wagerweave-secrets}"
    --set-string "database.storageClass=${POSTGRES_STORAGE_CLASS:-local-path}"
    --set-string "database.size=${POSTGRES_STORAGE_SIZE:-10Gi}"
)

case "$mode" in
    lint)
        exec helm lint "$chart" "${values[@]}"
        ;;
    render)
        exec helm template wagerweave "$chart" --namespace "$namespace" "${values[@]}"
        ;;
    apply)
        upgrade=(upgrade --install wagerweave "$chart" --namespace "$namespace"
            --create-namespace --wait --timeout 10m)
        if [[ -n ${KUBE_CONTEXT:-} ]]; then
            upgrade+=(--kube-context "$KUBE_CONTEXT")
        fi
        exec helm "${upgrade[@]}" "${values[@]}"
        ;;
esac
