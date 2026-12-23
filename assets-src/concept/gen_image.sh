#!/usr/bin/env bash
# usage: gen_image.sh <out-name> <model> <extra_params json> <prompt-file>
set -u
name="$1"; model="$2"; extra="$3"; pf="$4"
args=$(python - "$model" "$extra" "$pf" <<'PY'
import sys,json
print(json.dumps({"prompt":open(sys.argv[3],encoding="utf-8").read(),"model":sys.argv[1],"extra_params":json.loads(sys.argv[2])},ensure_ascii=True))
PY
)
atlas-skillhub gateway call-tool --service liclick --tool generate_image --args "$args" > "$name.log" 2>&1
echo "exit $? for $name"; tail -c 1500 "$name.log"
