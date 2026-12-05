#!/usr/bin/env bash
set -euo pipefail

namespace=${KUBE_NAMESPACE:-wagerweave}
app_secret=${APP_SECRET_NAME:-wagerweave-secrets}
pull_secret=${IMAGE_PULL_SECRET:-wagerweave-registry}
kube=(kubectl --namespace "$namespace")
if [[ -n ${KUBE_CONTEXT:-} ]]; then
    kube+=(--context "$KUBE_CONTEXT")
fi

if [[ -n ${GHCR_READ_TOKEN:-} ]]; then
    : "${GHCR_USERNAME:?Set GHCR_USERNAME for the package pull credential}"
    jq -n --arg name "$pull_secret" '{
        apiVersion: "v1",
        kind: "Secret",
        metadata: {name: $name},
        type: "kubernetes.io/dockerconfigjson",
        data: {".dockerconfigjson": ({auths: {"ghcr.io": {
            auth: ((env.GHCR_USERNAME + ":" + env.GHCR_READ_TOKEN) | @base64)
        }}} | @json | @base64)}
    }' | "${kube[@]}" apply --server-side --field-manager=wagerweave-release --filename -
fi
if [[ -z $("${kube[@]}" get secret "$pull_secret" --ignore-not-found --output name) ]]; then
    printf 'Set the development GHCR_READ_TOKEN secret with read:packages or create %s in %s.\n' \
        "$pull_secret" "$namespace" >&2
    exit 1
fi

existing=$("${kube[@]}" get secret "$app_secret" --ignore-not-found --output name)
if [[ -z $existing ]]; then
    keys=(
        POSTGRES_PASSWORD
        TUMBLE_ENGINE_TOKEN PLINKO_ENGINE_TOKEN MINES_ENGINE_TOKEN SPIRE_ENGINE_TOKEN
        BLACKJACK_ENGINE_TOKEN HILO_ENGINE_TOKEN
        BACKOFFICE_RGS_TOKEN BACKOFFICE_USERNAME BACKOFFICE_PASSWORD_HASH BACKOFFICE_PERMISSIONS
    )
    entries=()
    for key in "${keys[@]}"; do
        value=${!key-}
        if [[ ( -z $value && $key != BACKOFFICE_PERMISSIONS ) || $value == *[$'\r\n']* ]]; then
            printf 'Set a single-line value for %s in the release environment.\n' "$key" >&2
            exit 1
        fi
        entries+=("$key=$value")
    done
    printf '%s\n' "${entries[@]}" | "${kube[@]}" create secret generic "$app_secret" --from-env-file=/dev/stdin
fi
