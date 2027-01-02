#!/bin/bash
# Hangs made-up works marked ДЕМО on this checkout's exhibition (make exhibit-demo), through the same admin API the
# owner uses. Local only: it signs in with the dev login, which the api has on localhost alone. The works show
# up with "(демо)" in their names; delete them on /admin/exhibit, or run it again with --clear.
set -euo pipefail
cd "$(dirname "$0")/exhibit-demo"
SITE="http://localhost:${WEB_PORT:-3000}"
API="http://localhost:${API_PORT:-8080}/api/v1"
[ -n "${ARENA_OWNER_EMAIL:-}" ] || { echo "ARENA_OWNER_EMAIL is not set (~/.config/tolerance/env): it is the admin the demo signs in as"; exit 1; }
jar=$(mktemp); trap 'rm -f "$jar"' EXIT
call() { curl -sS --fail-with-body -b "$jar" -c "$jar" -H "Origin: $SITE" "$@"; }

call -X POST "$API/auth/dev" -H 'Content-Type: application/json' -d "{\"email\": \"$ARENA_OWNER_EMAIL\"}" > /dev/null
for id in $(call "$API/admin/exhibit" | jq -r '.halls[].works[] | select(.model | endswith("(демо)")) | .id'); do
  call -X DELETE "$API/admin/exhibit/works/$id"
done
# The dog's photo: only where there is none yet, and taken down again only if it is still the demo one.
photo() { call "$API/admin/exhibit" | jq -r '.halls[] | select(.slug == "dog") | .source.hash // ""'; }
hang() {
  call "$API/admin/exhibit" | jq --arg source "$1" '.halls[] | select(.slug == "dog") | {prompt, source: $source, source_w: 1200, source_h: 1200}' |
    call -X PUT "$API/admin/exhibit/halls/dog" -H 'Content-Type: application/json' -d @-
}
demo_photo=$(call --data-binary @dog-source.jpg "$API/admin/exhibit/media" | jq -r .hash)
[ "$(photo)" != "$demo_photo" ] || hang ""
[ "${1:-}" != --clear ] || { echo "demo works removed"; exit 0; }

file() { [ -z "$1" ] || call --data-binary "@$1" "$API/admin/exhibit/media" | jq -r .hash; }
# hall position model media preview w h app_url
work() {
  jq -n --arg hall "$1" --argjson position "$2" --arg model "$3 (демо)" --arg media "$(file "$4")" --arg preview "$(file "$5")" \
    --argjson preview_w "$6" --argjson preview_h "$7" --arg app_url "$8" \
    '$ARGS.named + {tool: "пример, не настоящая работа", note: "", cost_usd: 0.12, seconds: 754, attempts: 2, published: true}' |
    call "$API/admin/exhibit/works" -H 'Content-Type: application/json' -d @- > /dev/null
}
[ -n "$(photo)" ] || hang "$demo_photo"
work dog 1 Claude dog-1.jpg dog-1.jpg 1200 1200 ""
work dog 2 ChatGPT dog-2.jpg dog-2.jpg 1200 900 ""
work film 1 Claude film-1.mp4 film-1.jpg 1280 720 ""
work film 2 ChatGPT film-2.mp4 film-2.jpg 1280 720 ""
work duck 1 Claude "" duck-1.jpg 1280 800 "https://example.com/"
work duck 2 ChatGPT "" duck-2.jpg 1280 800 "https://example.com/"
echo "demo works are up: $SITE/new_year_2027"
