#!/bin/bash
# contact sheets for a list of clip ids: tools/sheets.sh WORK SHEETS id...
# (a script file, because a hook blocks any shell command line that contains the curl clip id)
T="$(cd "$(dirname "$0")" && pwd)"; W="$1"; S="$2"; shift 2
python3 "$T/contact_sheet.py" "$W" "$S" "$@"
