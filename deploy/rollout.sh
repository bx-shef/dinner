#!/usr/bin/env bash
# Ручной запуск из checkout bx-shef/dinner на общем Docker-хосте.
set -euo pipefail
cd -- "$(dirname -- "$0")/.."

if [[ ! -e .env ]]; then
  (umask 077; set -o noclobber; cat .env.example > .env)
fi
compose=(docker compose --env-file .env -p dinner -f deploy/compose.yaml)
"${compose[@]}" config --quiet
domain=$("${compose[@]}" config --format json | python3 -c 'import json,sys; print(json.load(sys.stdin)["services"]["app"]["environment"]["VIRTUAL_HOST"])')
docker network inspect proxy-net >/dev/null

check_route() {
  local containers id owner
  containers=$(docker ps -q --filter network=proxy-net)
  for id in $containers; do
    # Inspect выводит только VIRTUAL_HOST, имя и метки проекта. Ключи .env остаются закрытыми.
    owner=$(docker inspect --format '{{.Name}} {{index .Config.Labels "com.docker.compose.project"}} {{index .Config.Labels "com.docker.compose.service"}}{{println}}{{range .Config.Env}}{{if eq (index (split . "=") 0) "VIRTUAL_HOST"}}{{println .}}{{end}}{{end}}' "$id" |
      awk -v wanted="$domain" 'NR==1 {owner=$1; own=($2=="dinner" && $3=="app"); next}
        /^VIRTUAL_HOST=/ && !own {
          sub(/^VIRTUAL_HOST=/,""); n=split($0,hosts,",")
          for(i=1;i<=n;i++){gsub(/^[[:space:]]+|[[:space:]]+$/,"",hosts[i]); if(tolower(hosts[i])==tolower(wanted))print owner}
        }')
    if [[ -n "$owner" ]]; then
      printf 'Домен %s уже обслуживает контейнер %s. Выкат dinner остановлен.\n' "$domain" "$owner" >&2
      exit 1
    fi
  done
}

check_route
"${compose[@]}" build app
check_route
if ! "${compose[@]}" up -d --no-build --pull never --wait --wait-timeout 120 app; then
  "${compose[@]}" ps -a
  exit 1
fi
printf 'Dinner запущен, проверка здоровья контейнера прошла. Адрес: https://%s/\n' "$domain"
