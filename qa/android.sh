#!/bin/bash
# Emulator run. System apps' "isn't responding" windows are hidden; our own crash or freeze still fails the run through logcat.
adb install qa/app.apk && adb shell settings put global hide_error_dialogs 1; sleep 45; adb logcat -G 8M; adb logcat -c
R=0; ANDROID_QA=1 bash qa/run.sh || R=$?
adb logcat -d '*:W' ReactNativeJS:V > qa/out/logcat.txt
if grep -E 'ANR in com\.prisra|FATAL EXCEPTION|Process: com\.prisra' qa/out/logcat.txt; then R=1; fi
exit $R
