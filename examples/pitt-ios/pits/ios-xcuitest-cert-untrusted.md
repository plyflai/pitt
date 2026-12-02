---
id: ios-xcuitest-cert-untrusted
topic: devices & UI automation
line: UI tests on a real iPhone fail with 'Developer App Certificate is not trusted' while the main app opens fine
status: rule
evidence: device
applies: real-device XCUITest, any iOS app
seen: 2
created: 2026-12-02
updated: 2026-12-02
---
## Symptom
The UI test runner won't start on a real device: `Developer App Certificate is not trusted`, although the main app opens fine. A newly connected device hits it too.

## Root cause
The runner's developer certificate must be verified on the device, and the device must be online while verifying.

## Fix
Ask the user: Settings → General → VPN & Device Management → Developer App → "Verify App" (phone online), then rerun. A new device also needs Developer Mode and Settings → Developer → Enable UI Automation.

## Don't
Don't tap system trust dialogs on the user's behalf. Don't confuse it with `ios-xcuitest-automation-timeout`.
