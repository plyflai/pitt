---
id: ios-xcuitest-automation-timeout
topic: devices & UI automation
line: "UI automation on a real iPhone won't start: 'Timed out while enabling automation mode', or the phone keeps asking for its passcode"
status: rule
evidence: device
applies: real-device XCUITest, any iOS app (seen on iOS 26/27)
seen: 4
created: 2026-12-02
updated: 2026-12-02
said:
  - is the phone locked?
---
## Symptom
`xcodebuild test` on a real iPhone fails after ~65 s with `The test runner failed to initialize for UI testing. (Underlying Error: Timed out while enabling automation mode.)`, exit code 65. Or the phone shows "Enter iPhone passcode for …" / "Enable UI Automation"; entering it works once, then it asks again next run.

## Root cause
The runner was launched without `DYLD_LIBRARY_PATH=/Applications/Xcode.app/Contents/Developer/usr/lib`. XCTest's configuration service then authenticates under the runner's own code identity instead of Xcode's, so the device wants a manual confirmation every time. With the variable set it authenticates as Xcode and reuses the saved USB pairing. It is not a locked screen and not revoked trust: logs show `passcodeRequired: false` and `unlockedSinceBoot: true` while it still times out.

## Fix
Prefix every real-device XCUITest launch, wherever it happens (shell, script, CI):

```
DYLD_LIBRARY_PATH=/Applications/Xcode.app/Contents/Developer/usr/lib \
xcodebuild test -project <App>.xcodeproj -scheme <UITests> \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  -destination id=<device UUID>
```

## Don't
Don't diagnose it as a locked phone and ask the user to unlock it — that misdiagnosis was made three times before this pit existed. Don't rerun in a loop; don't treat it as a dead end that needs a passcode every run.
