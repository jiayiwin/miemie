#!/usr/bin/env bash
# usage: gen_music.sh <out-name> <extra_params json> <prompt-file>
set -u
name="$1"; extra="$2"; pf="$3"
args=$(python - "$extra" "$pf" <<'PY'
import sys,json
print(json.dumps({"prompt":open(sys.argv[2],encoding="utf-8").read(),"model":"lyria-4","extra_params":json.loads(sys.argv[1])},ensure_ascii=True))
PY
)
atlas-skillhub gateway call-tool --service liclick --tool generate_music --args "$args" > "$name.log" 2>&1
echo "exit $? for $name"; tail -c 1200 "$name.log"
