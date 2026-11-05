#!/usr/bin/env bash
# Releases and deploys from this machine: checks, image, pin + tag, VPS.
#
#   ops/release.sh 0.1.0
#
# Needs: a clean tree on main, `gh` logged in with write:packages, Docker buildx,
# the "ssh hetzner cloud" key in the SSH agent (1Password), and a filled-in
# travel.env next to this repo's compose.yml (gitignored; copied to the host).
set -euo pipefail

V=${1:?usage: ops/release.sh X.Y.Z}
HOST=root@167.235.51.118
DIR=/opt/travel
IMAGE=ghcr.io/mqqx/travel

cd "$(dirname "$0")/.."

[[ $V =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "version must be X.Y.Z" >&2; exit 1; }
[[ $(git branch --show-current) == main ]] || { echo "release from main" >&2; exit 1; }
[[ -z $(git status --porcelain) ]] || { echo "the tree is not clean" >&2; exit 1; }
[[ -f travel.env ]] || { echo "travel.env is missing, copy .env.example and fill it in" >&2; exit 1; }
if grep -qE '^CF_ACCESS_AUD=0+$' travel.env; then
	echo "travel.env still has the example values" >&2
	exit 1
fi

# The VPS only knows the "ssh hetzner cloud" key; with several keys in the agent it
# hangs up before reaching it, so pin it (see ../infra/README.md, "Access")
KEY=$(mktemp)
trap 'rm -f "$KEY"' EXIT
ssh-add -L | grep 'hetzner cloud' > "$KEY" || { echo "'ssh hetzner cloud' key not in the agent" >&2; exit 1; }
SSH=(ssh -o IdentitiesOnly=yes -i "$KEY" "$HOST")
SCP=(scp -q -o IdentitiesOnly=yes -i "$KEY")

echo "== checks"
npm ci --silent
npm run lint
npm run check
npm test
# The browser tests: chiefly that the CSP still lets the map, the journey and a shared link work
npx playwright install chromium
npm run e2e

echo "== image $IMAGE:$V"
gh auth token | docker login ghcr.io -u mqqx --password-stdin >/dev/null
docker buildx build --platform linux/amd64 \
	--label org.opencontainers.image.source=https://github.com/mqqx/travel \
	--label org.opencontainers.image.version="$V" \
	--label org.opencontainers.image.revision="$(git rev-parse HEAD)" \
	--build-arg APP_VERSION="$V" \
	--build-arg APP_REVISION="$(git rev-parse --short HEAD)" \
	-t "$IMAGE:$V" --push .

echo "== pin, tag, push"
perl -pi -e 's|^(\s*image: ghcr\.io/mqqx/travel:).*$|${1}'"$V"'|' compose.yml
git commit -q -m "chore(deploy): pin the image to $V so the host runs exactly this release" compose.yml || true
git tag "v$V"
git push -q --atomic origin main "v$V"

echo "== deploy"
"${SSH[@]}" "mkdir -p $DIR/data && chown 1000:1000 $DIR/data"
"${SCP[@]}" compose.yml "$HOST:$DIR/compose.yml"
"${SCP[@]}" travel.env "$HOST:$DIR/travel.env"
"${SSH[@]}" "chmod 600 $DIR/travel.env"
# The package is private: the host pulls with this machine's token in a throwaway
# docker config, removed right after. Never log in to root's own config: docker keeps
# one login per registry, so it would replace baxi's pull token, and a logout clears it
gh auth token | "${SSH[@]}" "cd $DIR && export DOCKER_CONFIG=\$(mktemp -d) && trap 'rm -rf \"\$DOCKER_CONFIG\"' EXIT \
	&& docker login ghcr.io -u mqqx --password-stdin >/dev/null && docker compose pull -q"
"${SSH[@]}" "cd $DIR && docker compose up -d"

echo "== waiting for health"
for _ in $(seq 30); do
	status=$("${SSH[@]}" "docker inspect -f '{{.State.Health.Status}}' travel" 2>/dev/null || true)
	if [[ $status == healthy ]]; then
		echo "deployed $V — healthy"
		exit 0
	fi
	sleep 2
done
echo "travel is not healthy after 60 s: ssh $HOST 'docker logs travel'" >&2
exit 1
