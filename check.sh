#!/bin/sh
# Type check, production build and all tests, side by side.
cd "$(dirname "$0")" || exit 1
log=$(mktemp -d)
npx tsc --noEmit >"$log/types" 2>&1 & a=$!
npx vite build >"$log/build" 2>&1 & b=$!
npx vitest run >"$log/tests" 2>&1 & c=$!
status=0
wait $a || { status=1; cat "$log/types"; }
wait $b || { status=1; cat "$log/build"; }
wait $c || { status=1; grep -E 'FAIL|Error' "$log/tests" | head -30; }
grep -E 'Test Files|Tests|Duration' "$log/tests"
rm -r "$log"
[ $status = 0 ] && echo 'All checks passed'
exit $status
