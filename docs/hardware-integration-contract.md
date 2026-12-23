# Robot Wi-Fi monitoring · 2026-12-22

Source: team interface contract v0.1, sections 2 and 4. The monitor reads
status only. Join Robot-ESP32 manually and keep Wi-Fi active without internet.

## Current firmware

GET http://192.168.4.1/api once per second, no concurrent requests. The team
allows faster polling, but 1 Hz matches the evaluation target. The app accepts
HTTP(S) paths /api and /durum only. Do not configure redirects to command paths.
No motor, balance, configuration or OTA requests. The separate 200 Hz UDP
receiver runs in the local Expo module alongside HTTP for the default endpoint.
See [field setup](robot-wifi.md). Mode-only responses can confirm reachability
without a pose. A present but malformed z or t rejects the sample.

- t is unsigned 32-bit milliseconds since boot, never a calendar date. z must
  contain six finite entries in order: signed travel (m), speed (m/s), pitch
  (degrees, positive forward), pitch rate (degrees/s), yaw (degrees, positive
  left), yaw rate (degrees/s). Travel is a robot estimate, independent of camera
  measurements. hamW remains rad/s. Motor and encoder pairs are right then left.
- vbat is fixed in the supplied logs. Only show positive voltage with
  ayar.akuOlc and ads both enabled. Never infer charge from voltage. Missing charge stays unknown, so a valid pose alone cannot verify charging.
- An unchanged uptime does not refresh HTTP data. A deadline of 2001 ms from
  the first attempt or last valid sample cancels pending work, hides readings
  and retries after 2 s. Manual disconnect cancels retries. Hz is computed from
  the last up to 10 valid arrival intervals on the phone's monotonic clock.
  Background scheduling and firmware clock synchronization remain unverified.

## Proposed v2

Select http://192.168.4.1/durum or ws://192.168.4.1:81/ only after firmware
support is confirmed. Both accept v=2, t_ms and durus.egim. Remaining fields
are optional. Null measurements stay unavailable. Only SARJ_OLUYOR indicates
charging. DOLU, YOK and HATA are distinct. Plug state alone is insufficient.
A connected glove's q is interpreted as neutral-relative [w,x,y,z] in local
model axes pending mounting calibration. No finger bend is inferred. Legacy
WebSocket fixtures retain timestamp (epoch ms), tiltAngleDeg and charging.

## Device verification

Rebuild native apps after configuration changes. Android permits cleartext for
192.168.4.1 via the Expo plugin. iOS declares local network access. Expo Go
does not apply project native plugins. Verify permissions, network routing,
actual JSON, axis signs, cadence and disconnect/recovery on the target phone.
Web preview requires compatible browser and ESP32 CORS policies.
