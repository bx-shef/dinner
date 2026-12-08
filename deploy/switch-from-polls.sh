#!/usr/bin/env bash
# Однократная передача домена Dinner; повторный запуск проверяет текущий маршрут.
set -euo pipefail
domain=polls.bx-shef.by
cd -- "$(dirname -- "$0")/.."
export DOMAIN="$domain"
dc=(docker compose --env-file .env -p dinner -f deploy/compose.yaml)
"${dc[@]}" config --quiet
dinner=$("${dc[@]}" ps --all --quiet app)
polls=$(docker inspect -f '{{.Id}}' polls)
labels='{{index .Config.Labels "com.docker.compose.project"}}/{{index .Config.Labels "com.docker.compose.service"}}'
if [[ -z "$dinner" || $(docker inspect -f "$labels" "$polls") != polls/app ||
      $(docker inspect -f "$labels" "$dinner") != dinner/app ]]; then
  echo 'Проверьте наличие контейнеров polls/app и dinner/app.' >&2
  exit 1
fi
for container in "$dinner" "$polls"; do
  if ! docker inspect -f '{{range .Config.Env}}{{if eq (index (split . "=") 0) "VIRTUAL_HOST"}}{{println .}}{{end}}{{end}}' "$container" |
      grep -Fxq "VIRTUAL_HOST=$domain"; then
    echo "Проверьте VIRTUAL_HOST контейнера ${container:0:12}." >&2
    exit 1
  fi
done

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
# Выводим только статусы и адрес, без содержимого меню, паролей и окружения.
probe() {
  local label=$1 health api login match=no
  shift
  local opts=(--silent --show-error --noproxy '*' --connect-timeout 2 --max-time 4 "$@")
  health=$(curl "${opts[@]}" -o "$scratch/health" -w '%{http_code} %{remote_ip}' "https://$domain/healthz") || :
  if [[ $health == 200\ * ]] && python3 -c 'import json,sys; sys.exit(json.load(open(sys.argv[1])).get("ok") is not True)' "$scratch/health" 2>/dev/null; then match=yes; fi
  api=$(curl "${opts[@]}" -o /dev/null -w '%{http_code}' "https://$domain/api/menu") || :
  login=$(curl "${opts[@]}" -o /dev/null -w '%{http_code}' "https://$domain/login") || :
  printf '%s: healthz=%s json_ok=%s api=%s login=%s\n' "$label" "$health" "$match" "$api" "$login"
  [[ $match == yes && $api == 401 && $login == 200 ]]
}

if [[ $(docker inspect -f '{{.State.Running}}' "$polls") == true ]]; then
  docker stop "$polls"
fi
if [[ $(docker inspect -f '{{.State.Running}}' "$dinner") != true ]]; then
  docker start "$dinner"
fi
for ((i=0; i<30; i++)); do
  state=$(docker inspect -f '{{.State.Status}}/{{.State.Health.Status}}' "$dinner")
  [[ $state == running/healthy ]] && break
  [[ $state == running/starting ]] || break
  sleep 2
done
echo "Dinner: $state"
[[ $state == running/healthy ]] || exit 1
for ((i=0; i<6; i++)); do
  if probe 'HTTPS через DNS'; then
    echo "Готово: https://$domain/"
    exit 0
  fi
  sleep 3
done
probe 'HTTPS напрямую к прокси на 127.0.0.1' --resolve "$domain:443:127.0.0.1" || :
echo 'Dinner оставлен запущенным. Диагностика маршрута:'
docker ps --filter publish=443 --format 'HTTPS: {{.Names}} | сети: {{.Networks}} | {{.Ports}}'
docker network inspect proxy-net --format '{{range .Containers}}{{println .Name .IPv4Address}}{{end}}'
ip=$(docker inspect -f '{{with index .NetworkSettings.Networks "proxy-net"}}{{.IPAddress}}{{end}}' "$dinner")
if [[ -n "$ip" ]]; then
  image=$(docker inspect -f '{{.Image}}' "$dinner")
  docker run --rm --pull never --network proxy-net --entrypoint node "$image" -e '
    fetch(process.argv[1], {signal: AbortSignal.timeout(5000)})
      .then(async r => console.log("proxy-net → Dinner:", r.status, "ok =", (await r.json()).ok))
      .catch(e => { console.error("proxy-net → Dinner:", e.cause?.code || e.message); process.exitCode = 1 })
  ' "http://$ip:3000/healthz"
else
  echo 'У Dinner нет IPv4 в proxy-net.'
fi
exit 1
