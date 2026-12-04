# K3s deployment

The chart runs the virtual-credit sandbox and public demos on K3s. It installs PostgreSQL on a persistent volume, runs the database migrations before starting the RGS, and deploys the six engines, landing site, game client, and Backoffice. A NetworkPolicy restricts inbound connections to the internal services to pods in this release.

Use the DevOps repo's `bootstrap.sh --web` for Traefik and ServiceLB. Point the three DNS records at the server and allow TCP 80 and 443. Run the deployment commands with Helm, kubectl, and a kubeconfig that can reach the cluster, such as from the server or through SSH. [K3s ingress documentation](https://docs.k3s.io/networking/networking-services)

## Set the environment

Copy [the environment example](.env.example) to `.env.k3s` in the repo root, set the values for your environment, and load it with `set -a; source ./.env.k3s; set +a`. The same variables can be exported by a CI environment.

| Variable                         | Purpose                                                         |
| -------------------------------- | --------------------------------------------------------------- |
| `LANDING_HOST`                   | Hostname for the studio site                                    |
| `GAMES_HOST`                     | Hostname for the game client and its public RPC proxy           |
| `BACKOFFICE_HOST`                | Hostname for the Backoffice web app                             |
| `INGRESS_TLS_SECRET`             | TLS Secret covering all three hostnames                         |
| `CERT_MANAGER_CLUSTER_ISSUER`    | Existing cert-manager ClusterIssuer that provisions that Secret |
| `IMAGE_PREFIX`, `IMAGE_TAG`      | Registry prefix and tag shared by all application images        |
| `IMAGE_PLATFORMS`                | Platforms to build, such as `linux/arm64` for an Ampere node    |
| `KUBE_NAMESPACE`, `KUBE_CONTEXT` | Namespace and optional kubeconfig context for Helm              |

Use hostnames such as `games.wagerweave.example.com` without a scheme or path. The landing app redirects demo requests to the configured games hostname, so the same images can move between environments. With `INGRESS_TLS_SECRET` set, the chart uses HTTPS for demo URLs and enables secure Backoffice session cookies. Supply a TLS Secret in the namespace or set `CERT_MANAGER_CLUSTER_ISSUER` to an existing issuer. Leave both variables empty for a local HTTP environment. [cert-manager Ingress configuration](https://cert-manager.io/docs/usage/ingress/)

## Prepare images and secrets

Build and publish the versioned images from the repository root.

```sh
docker buildx bake -f infra/k3s/docker-bake.hcl --push
```

For private images, create a registry pull Secret in the namespace and pass its name as `IMAGE_PULL_SECRET`. Use the same image prefix and tag for the build and deploy.

Use kubectl with the same kubeconfig and context as Helm. Create the namespace and populate `.env.k3s-secrets` with the following keys as plain `KEY=value` entries.

```dotenv
POSTGRES_PASSWORD=
TUMBLE_ENGINE_TOKEN=
PLINKO_ENGINE_TOKEN=
MINES_ENGINE_TOKEN=
SPIRE_ENGINE_TOKEN=
BLACKJACK_ENGINE_TOKEN=
HILO_ENGINE_TOKEN=
BACKOFFICE_RGS_TOKEN=
BACKOFFICE_USERNAME=
BACKOFFICE_PASSWORD_HASH=
BACKOFFICE_PERMISSIONS=games.manage,operators.manage,promotions.manage,limits.manage
```

Generate a distinct hexadecimal value with `openssl rand -hex 32` for the PostgreSQL password and each token. Use the bcrypt setup in the [Backoffice README](../../apps/backoffice/web/README.md) for the staff password and put the hash in the env file without shell quotes. Keep the PostgreSQL password consistent with the existing database volume on upgrades.

```sh
kubectl create namespace "$KUBE_NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -
kubectl -n "$KUBE_NAMESPACE" create secret generic "${APP_SECRET_NAME:-wagerweave-secrets}" \
  --from-env-file=.env.k3s-secrets --dry-run=client -o yaml | kubectl apply --server-side -f -
```

## Render and deploy

```sh
bash infra/k3s/deploy.sh lint
bash infra/k3s/deploy.sh render
bash infra/k3s/deploy.sh apply
kubectl -n "$KUBE_NAMESPACE" get deployments,statefulsets,ingress,pvc
```

The apply command waits for the workloads to become ready. See the migration output with `kubectl -n "$KUBE_NAMESPACE" logs deployment/rgs -c migrate` if the RGS is waiting to start. PostgreSQL uses K3s's `local-path` storage by default. Set `POSTGRES_STORAGE_CLASS` and `POSTGRES_STORAGE_SIZE` before the first deployment, and back up the database volume separately from the K3s datastore. [K3s volume documentation](https://docs.k3s.io/add-ons/storage)
