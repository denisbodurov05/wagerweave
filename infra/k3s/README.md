# K3s deployment

The chart runs the virtual-credit sandbox and public demos on K3s. It installs PostgreSQL on a persistent volume, runs the database migrations before starting the RGS, and deploys the eight engines, landing site, game client, and Backoffice. A NetworkPolicy restricts inbound connections to the internal services to pods in this release.

Use the DevOps repo's `bootstrap.sh --web` for Traefik and ServiceLB. Point the published hostnames at the server and allow TCP 80 and 443. Run the deployment commands with Helm, kubectl, and a kubeconfig that can reach the cluster through SSH or from the server. [K3s ingress documentation](https://docs.k3s.io/networking/networking-services)

## Release from GitHub Actions

1. Run **Build images** from the default branch. Select `all` for the first deployment, or select `landing`, `client`, `backoffice`, `rgs`, `engines`, or one named engine. Use `linux/amd64` for the Netcup development VPS. The run summary reports the published tag to release.
2. Run **Release to K3s** from the default branch. Select the environment and module, then enter that tag. Use `all` for the first release and for changes to the chart, registry prefix, or ingress settings.

Each release requires a successful image build and CI run for the image's source commit. It resolves the chosen images to registry digests before applying Helm. `backoffice` releases both the web and API images. `rgs` uses the same digest for the API and its migration init container. A module release reuses the installed chart values and updates only its image digests. Helm waits for readiness and rolls back a failed upgrade. Keep RGS database migrations compatible with the versions still running during a release.

### Prepare a GitHub environment

Create the namespace on the target cluster and apply [the deployment account and role](deployer.yaml) there. Give the workflow a kubeconfig for that account with the cluster CA and server URL `https://127.0.0.1:6443`. Create a dedicated SSH login whose deployment key only forwards TCP to `127.0.0.1:6443` on the server.

| Setting                  | GitHub environment entry                                  |
| ------------------------ | --------------------------------------------------------- |
| `KUBE_CONFIG`            | Secret containing the namespace-scoped kubeconfig YAML    |
| `DEPLOY_SSH_KEY`         | Secret containing the dedicated SSH private key           |
| `DEPLOY_SSH_HOST`        | VPS address on SSH port 22                                |
| `DEPLOY_SSH_USER`        | SSH login, defaults to `wagerweave-deploy`                |
| `DEPLOY_SSH_KNOWN_HOSTS` | Verified SSH host key in OpenSSH known-hosts format       |
| `GHCR_READ_TOKEN`        | Secret holding a classic PAT with `read:packages`         |
| `GHCR_USERNAME`          | Account holding the PAT, defaults to the repository owner |
| `IMAGE_PULL_SECRET`      | Pull Secret name, defaults to `wagerweave-registry`       |

The build publishes to `ghcr.io/<owner>/<repo>` by default. To use a different GHCR prefix, set `IMAGE_PREFIX` in both the repository variables for builds and the GitHub environment variables for releases. The workflow can use a pre-provisioned pull Secret in place of `GHCR_READ_TOKEN`.

The first full release provisions the application Secret from the password and token secrets below. Set `BACKOFFICE_USERNAME` and `BACKOFFICE_PERMISSIONS` as environment variables. Later releases reuse that Secret. On a full release, the workflow adds `WHEEL_ENGINE_TOKEN` and `SHELL_ENGINE_TOKEN` to an existing application Secret if either key is missing. The development workflow defaults to private Backoffice access. Set `INGRESS_BACKOFFICE_ENABLED=true` and configure TLS when publishing the Backoffice hostname.

## Set the environment

Copy [the environment example](.env.example) to `.env.k3s` in the repo root, set the values for your environment, and load it with `set -a; source ./.env.k3s; set +a`. The same variables can be exported by a CI environment.

| Variable                         | Purpose                                                         |
| -------------------------------- | --------------------------------------------------------------- |
| `LANDING_HOST`                   | Hostname for the studio site                                    |
| `GAMES_HOST`                     | Hostname for the game client and its public RPC proxy           |
| `MATH_HOST`                      | Optional hostname for the game mathematics site                 |
| `BACKOFFICE_HOST`                | Hostname for the Backoffice web app                             |
| `INGRESS_BACKOFFICE_ENABLED`     | Whether to publish Backoffice ingress                           |
| `INGRESS_TLS_SECRET`             | TLS Secret covering the published hostnames                     |
| `CERT_MANAGER_CLUSTER_ISSUER`    | Existing cert-manager ClusterIssuer that provisions that Secret |
| `IMAGE_PREFIX`, `IMAGE_TAG`      | Registry prefix and tag shared by all application images        |
| `IMAGE_PLATFORMS`                | Platforms to build, such as `linux/arm64` for an Ampere node    |
| `KUBE_NAMESPACE`, `KUBE_CONTEXT` | Namespace and optional kubeconfig context for Helm              |

Use hostnames such as `games.wagerweave.example.com` without a scheme or path. The landing app redirects demo requests to the configured games hostname, so the same images can move between environments. With `INGRESS_TLS_SECRET` set, the chart uses HTTPS for demo URLs and enables secure cookies on the published Backoffice ingress. Supply a TLS Secret in the namespace or set `CERT_MANAGER_CLUSTER_ISSUER` to an existing issuer. Leave both variables empty for a local HTTP environment. [cert-manager Ingress configuration](https://cert-manager.io/docs/usage/ingress/)

Set `MATH_HOST=math.wagerweave.com` in the release environment for the public math site. Point the hostname at the same ingress as the studio site and include it on the ingress TLS certificate. The `landing` image bundles both sites. Apply the chart and image together with a full release the first time you enable the hostname.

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
WHEEL_ENGINE_TOKEN=
SHELL_ENGINE_TOKEN=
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
