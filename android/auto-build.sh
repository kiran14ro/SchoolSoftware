#!/bin/bash
# =============================================================================
# SchoolSoftware ERP Android – Auto Build & Copy to Desktop
# =============================================================================
# This script WATCHES your Kotlin source files for changes.
# As soon as you edit any coding file, it automatically:
#   1. Builds the debug APK (./gradlew assembleDebug)
#   2. Copies the APK to your Desktop (SchoolSoftware.apk)
#
# Usage:
#   ./auto-build.sh          # Start watching (Ctrl+C to stop)
#   ./auto-build.sh --once   # Build once and copy to Desktop, then exit
# =============================================================================

set -e

ANDROID_DIR="$(cd "$(dirname "$0")" && pwd)"
DESKTOP_APK="/Users/alex/Desktop/SchoolSoftware.apk"
BUILD_APK="$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"
LOG_FILE="$ANDROID_DIR/build.log"
DEBOUNCE_SECONDS=2

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

log() {
    echo -e "${BLUE}[$(date '+%H:%M:%S')]${NC} $1" | tee -a "$LOG_FILE"
}

success() {
    echo -e "${GREEN}✓${NC} $1" | tee -a "$LOG_FILE"
}

error() {
    echo -e "${RED}✗${NC} $1" | tee -a "$LOG_FILE"
}

warning() {
    echo -e "${YELLOW}⚠${NC} $1" | tee -a "$LOG_FILE"
}

notify_desktop() {
    # macOS native notification
    osascript -e "display notification \"$1\" with title \"SchoolSoftware APK\"" 2>/dev/null || true
}

build_apk() {
    log "Building APK..."
    cd "$ANDROID_DIR"

    if ./gradlew assembleDebug --console=plain 2>&1 | tee -a "$LOG_FILE"; then
        if [ -f "$BUILD_APK" ]; then
            cp "$BUILD_APK" "$DESKTOP_APK"
            local size=$(du -h "$DESKTOP_APK" | cut -f1)
            success "APK copied to Desktop: $DESKTOP_APK ($size)"
            notify_desktop "APK built successfully ($size)"
        else
            error "Build succeeded but APK not found at $BUILD_APK"
            return 1
        fi
    else
        error "Build failed! Check $LOG_FILE for details."
        notify_desktop "Build failed!"
        return 1
    fi
}

# Get latest modification time of all Kotlin source files
get_source_hash() {
    find "$ANDROID_DIR/app/src/main/java" -name "*.kt" -type f -exec stat -f "%m" {} \; 2>/dev/null | sort -n | tail -1
}

# =============================================================================
# MAIN
# =============================================================================

if [ "$1" = "--once" ] || [ "$1" = "-o" ]; then
    build_apk
    exit $?
fi

# Watch mode
clear
echo -e "${CYAN}"
echo "============================================================"
echo "  SchoolSoftware ERP – Auto Build & Desktop Copy"
echo "============================================================"
echo -e "${NC}"
echo -e "Watching : ${CYAN}$ANDROID_DIR/app/src/main/java${NC}"
echo -e "Output   : ${CYAN}$DESKTOP_APK${NC}"
echo -e "Debounce : ${CYAN}${DEBOUNCE_SECONDS}s after last change${NC}"
echo ""
echo -e "Press ${RED}Ctrl+C${NC} to stop watching"
echo "============================================================"
echo ""

# Initial build
build_apk

LAST_HASH=$(get_source_hash)
PENDING_CHANGE=false

# Poll for changes every 2 seconds
while true; do
    sleep 2
    CURRENT_HASH=$(get_source_hash)

    if [ "$CURRENT_HASH" != "$LAST_HASH" ]; then
        if [ "$PENDING_CHANGE" = false ]; then
            warning "Source change detected – waiting ${DEBOUNCE_SECONDS}s before build..."
            PENDING_CHANGE=true
        fi
        LAST_HASH="$CURRENT_HASH"
        continue
    fi

    # No new change, but we have a pending change – debounce timer expired
    if [ "$PENDING_CHANGE" = true ]; then
        PENDING_CHANGE=false
        warning "Building after change..."
        build_apk
    fi
done