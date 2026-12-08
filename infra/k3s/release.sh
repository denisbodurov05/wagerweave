#!/usr/bin/env bash
set -euo pipefail

module=${1:-}
case "$module" in
    all) target=default ;;
    landing|client|backoffice|rgs|engines|tumble-engine|plinko-engine|mines-engine|spire-engine|blackjack-engine|hilo-engine|wheel-engine|shell-engine)
        target=$module ;;
    *) printf 'Choose a release module from the Build images workflow.\n' >&2; exit 2 ;;
esac

directory=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
cd "$directory/../.."
namespace=${KUBE_NAMESPACE:-wagerweave}
prefix=${IMAGE_PREFIX:?Set IMAGE_PREFIX to the image repository prefix}
tag=${IMAGE_TAG:?Set IMAGE_TAG to the published image tag}
if [[ ! $tag =~ ^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$ ]]; then
    printf 'IMAGE_TAG must be a container image tag.\n' >&2
    exit 2
fi

chart_revision=$(git rev-parse HEAD:infra/k3s/chart)
helm_options=(--namespace "$namespace")
if [[ -n ${KUBE_CONTEXT:-} ]]; then
    helm_options+=(--kube-context "$KUBE_CONTEXT")
fi

if [[ $module != all ]]; then
    if ! current=$(helm get values wagerweave "${helm_options[@]}" --output json); then
        printf 'Run a full release before releasing an individual module.\n' >&2
        exit 1
    fi
    if ! jq -e --arg chart "$chart_revision" --arg prefix "$prefix" \
        '.releaseChart == $chart and .images.prefix == $prefix' <<< "$current" >/dev/null; then
        printf 'Run a full release to apply the new chart or image repository.\n' >&2
        exit 1
    fi
fi

plan=$(docker buildx bake --file "$directory/docker-bake.hcl" --print "$target")
images=$(jq -er '.target | keys[]' <<< "$plan")
digests=()
while IFS= read -r image; do
    reference="$prefix/$image:$tag"
    if ! digest=$(docker buildx imagetools inspect "$reference" --format '{{.Manifest.Digest}}') ||
        [[ ! $digest =~ ^sha256:[a-f0-9]{64}$ ]]; then
        printf 'Could not resolve a published image digest for %s.\n' "$reference" >&2
        exit 1
    fi
    printf '%s -> %s\n' "$reference" "$digest"
    digests+=(--set-string "images.digests.$image=$digest")
done <<< "$images"

if [[ $module == all ]]; then
    exec bash "$directory/deploy.sh" apply --reset-values \
        --set-string "releaseChart=$chart_revision" "${digests[@]}"
fi

exec helm upgrade wagerweave "$directory/chart" "${helm_options[@]}" \
    --reuse-values --atomic --timeout 10m "${digests[@]}"
