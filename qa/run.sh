#!/bin/bash
# Walks the app in every language; one failing language does not hide the others.
export PATH="$PATH:$HOME/.maestro/bin" MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=300000; cd "$(dirname "$0")"; bad=0
for f in flow_*.yaml; do maestro test --debug-output "out/${f%.yaml}" "$f" || bad=1; done
exit $bad
