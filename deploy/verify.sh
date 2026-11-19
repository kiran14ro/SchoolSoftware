#!/usr/bin/env bash
# Post-deployment smoke check. Usage: ./deploy/verify.sh https://school.example.com
set -uo pipefail

BASE="${1:-http://localhost}"
fail=0

check() {
    local label="$1" url="$2" expected="$3"
    local code
    code=$(curl -s -o /dev/null -w '%{http_code}' -L --max-time 15 "$url" || true)
    if [ "$code" = "$expected" ]; then
        echo "  OK   $label ($code)"
    else
        echo "  FAIL $label -> $code (expected $expected)  $url"
        fail=1
    fi
}

echo "Verifying $BASE"
check "Frontend /login"           "$BASE/login"                             200
check "API root"                  "$BASE/api/"                              200
check "Login endpoint (POST)"     "$BASE/api/auth/login/"                   405  # GET on a POST-only view
check "Token refresh alias"       "$BASE/api/auth/token/refresh/"           405  # GET on a POST-only view
check "Deep link fallback"        "$BASE/students"                          200
check "Admin (redirect to login)" "$BASE/admin/"                            302

if [ "$fail" -eq 0 ]; then
    echo "All basic checks passed."
else
    echo "Some checks failed - inspect nginx/gunicorn logs."
fi
exit "$fail"
