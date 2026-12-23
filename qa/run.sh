#!/bin/bash
# Walks the app in every language; one failing language does not hide the others.
export PATH="$PATH:$HOME/.maestro/bin" MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=300000; cd "$(dirname "$0")"; bad=0
# Android removes the previous window for a moment after a data wipe and kills an app started right then: close it and let it settle first.
for f in flow_*.yaml; do [ -n "$ANDROID_QA" ] && { adb shell am force-stop com.prisra.ten4english; adb shell input keyevent HOME; sleep 8; }; maestro test --debug-output "out/${f%.yaml}" "$f" || bad=1; done
exit $bad
