#!/usr/bin/env bash
# Drives the program with scripted input and checks what the reminder thread prints.
# Usage: ./smoke_test.sh [binary]   (default: the ThreadSanitizer build, so races are reported too)
# Takes about 20 seconds, because it waits for real timers.
set -u
BIN=${1:-./plant_reminders_tsan}
passed=0
failed=0

# run <seconds-before-timeout>: reads the scripted input on stdin, sets $OUT and $STATUS.
run() {
  OUT=$(timeout "$1" "$BIN" 2>&1 | tr -d '\a')
  STATUS=${PIPESTATUS[0]}
}

ok() { echo "  ok    $1"; passed=$((passed + 1)); }
bad() { echo "  FAIL  $1"; failed=$((failed + 1)); }
has() { grep -qF -- "$2" <<<"$OUT" && ok "$1" || { bad "$1 (missing: $2)"; }; }
lacks() { grep -qF -- "$2" <<<"$OUT" && bad "$1 (unexpected: $2)" || ok "$1"; }
line_of() { grep -nF -- "$1" <<<"$OUT" | head -1 | cut -d: -f1; }
no_races() { grep -q "ThreadSanitizer" <<<"$OUT" && bad "$1: ThreadSanitizer reported a problem" || ok "$1: no data races reported"; }

echo "1. A due task triggers a reminder, and tasks can be marked done"
run 20 < <(printf '1\nBasil\n'; sleep 0.3; printf '2\n1\nWater basil\n2s\n'; sleep 3; printf '4\n3\n1\n4\n5\n')
has "reminder text printed" "*** REMINDER: Water basil  [Basil"
has "listed as reminder sent" "[!] Basil: Water basil"
has "marked done" "Marked task #1 as done."
has "listed as done" "[x] Basil: Water basil"
no_races "scenario 1"

echo "2. A task added later but due sooner wakes the sleeping reminder thread"
run 20 < <(printf '1\nFern\n2\n1\nLate\n3s\n2\n1\nEarly\n1s\n'; sleep 4.5; printf '5\n')
early=$(line_of "REMINDER: Early"); late=$(line_of "REMINDER: Late")
[[ -n "$early" && -n "$late" && "$early" -lt "$late" ]] && ok "Early (1s) fired before Late (3s)" || bad "reminder order wrong (early=$early late=$late)"
no_races "scenario 2"

echo "3. A task marked done before it is due never triggers a reminder"
run 20 < <(printf '1\nMint\n2\n1\nSkip\n2s\n2\n1\nKeep\n3s\n3\n1\n'; sleep 4; printf '5\n')
lacks "finished task stays quiet" "REMINDER: Skip"
has "other task still reminds" "REMINDER: Keep"
no_races "scenario 3"

echo "4. Bad input gets a clear message and does not crash"
run 20 < <(printf '2\n1\n\n1\nFern\n1\nfern\n2\n9\nWater\n1h\n2\n1\nWater\nnonsense\n2\n1\nWater\n25:00\n2\nabc\n3\n2\n1\nWater\n23:59\n3\n77\nzzz\n5\n')
has "empty plant name" "Name can't be empty."
has "task before any plant" "Add a plant first"
has "duplicate plant" "You already have a plant called"
has "unknown plant number" "There is no plant number 9."
has "unreadable time" "I couldn't read that time."
has "invalid clock time" "I couldn't read that time."
has "non-numeric plant number" "Please enter a plant number from the list."
has "valid clock time accepted" "Added task #1, due"
has "unknown task number" "There is no task number 77."
has "unknown command" "Unknown command."
no_races "scenario 4"

echo "5. Closing the input shuts both threads down cleanly (even with a task still pending)"
run 10 < <(printf '1\nFern\n2\n1\nWater\n1d\n')
[[ "$STATUS" == 0 ]] && ok "exit code 0, no hang" || bad "exit code $STATUS (124 means it hung)"
has "says goodbye" "Goodbye!"
no_races "scenario 5"

echo "6. 30 tasks added while the reminder thread is firing (both threads busy at once)"
run 30 < <(
  printf '1\nBasil\n'
  for i in $(seq 1 30); do printf '2\n1\nTask%s\n1s\n4\n' "$i"; done
  sleep 2.5
  printf '4\n5\n'
)
count=$(grep -cF "*** REMINDER:" <<<"$OUT")
[[ "$count" == 30 ]] && ok "exactly 30 reminders, none lost or repeated" || bad "expected 30 reminders, got $count"
no_races "scenario 6"

echo
echo "$passed passed, $failed failed"
[[ "$failed" == 0 ]]
