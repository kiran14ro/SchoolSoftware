#!/bin/bash
# Legacy alias. Runs the project in this folder, offline, with no sudo.
cd "$(dirname "$0")" || exit 1
exec bash start_mac.sh
