#!/bin/bash
# Retain the original direct TEST command.
exec bash "$(dirname "$0")/ios-archive.sh" test "$@"
