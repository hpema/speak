#!/usr/bin/env bash
# Starts, stops or checks the sounds model for Speak, in the background, on 127.0.0.1.
#
#   bash run.sh start|stop|status [DIR]     DIR as given to setup.sh (default ~/speak-sounds)
#
# It warms up with the Arabic native recordings of every site on this bench, so a first try is quick.
# Port: SPEAK_SOUNDS_PORT (default 8771); a site finds it at site_config "speak_sounds_url"
# (default http://127.0.0.1:8771).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
BENCH="$(cd "$HERE/../../../.." && pwd)"
DIR="${2:-$HOME/speak-sounds}"
PORT="${SPEAK_SOUNDS_PORT:-8771}"
PID="$DIR/server.pid"
LOG="$DIR/server.log"

running() { [ -s "$PID" ] && kill -0 "$(cat "$PID")" 2>/dev/null; }

case "${1:-status}" in
start)
	if running; then echo "already running (pid $(cat "$PID"))"; exit 0; fi
	warm=()
	for d in "$BENCH"/sites/*/public/files/speak-audio/ar-*; do [ -d "$d" ] && warm+=(--warm "$d"); done
	setsid nohup "$DIR/venv/bin/python" -I "$HERE/server.py" --model "$DIR/models/mm-wav2vec2-arabic-phoneme" \
		--audio-root "$BENCH/sites" "${warm[@]}" --port "$PORT" --threads 2 --int8 >"$LOG" 2>&1 </dev/null &
	echo $! >"$PID"
	for _ in $(seq 1 60); do
		if curl -fs --max-time 1 "http://127.0.0.1:$PORT/health" >/dev/null 2>&1; then echo "started (pid $(cat "$PID")), log in $LOG"; exit 0; fi
		running || { echo "it stopped: see $LOG"; exit 1; }
		sleep 1
	done
	echo "still loading after 60 s: see $LOG"
	;;
stop)
	if running; then kill "$(cat "$PID")" && rm -f "$PID" && echo "stopped"; else echo "not running"; rm -f "$PID"; fi
	;;
status)
	if running; then echo "running (pid $(cat "$PID")): $(curl -fs --max-time 2 "http://127.0.0.1:$PORT/health" || echo 'not answering yet')"; else echo "not running"; fi
	;;
*)
	echo "usage: run.sh start|stop|status [DIR]"
	exit 2
	;;
esac
