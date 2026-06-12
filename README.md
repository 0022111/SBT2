# SBT2 — Gen 2

A platform-agnostic PWA **session companion** for Storz & Bickel vaporizers over Web Bluetooth.

**The device knows its temperature. SBT2 knows your bowl.** Different compounds release at different temperatures — flavor low, potency high — and a chamber is spent progressively, not all at once. SBT2 combines the live chamber temperature, time-at-temperature, and draw detection into a per-bowl **extraction estimate**: how spent the bowl is, what kind of extraction you've gotten out of it (flavor / balanced / potent), and roughly how many draws remain. Everything runs on-device; nothing leaves your browser.

## 🚀 Live App

**[Open SBT2](https://0022111.github.io/SBT2/)** — works on Android Chrome and desktop Chrome/Edge.

No hardware handy? Tap **Try demo mode** — a built-in simulated Venty speaks the real byte protocol, so every feature works without a device.

## What's new in Gen 2

- **Bowl meter** — a per-bowl extraction estimate ("62% spent · ~4 hits left"), decomposed by temperature zone, with one-tap "new bowl" and S/M/L calibration. Heuristic, honestly labeled — but it answers the question you're actually asking.
- **Temperature dial** — drag anywhere on the 270° arc (or use arrow keys) to set the temperature; the arc fills with the live chamber temperature, zone markers and a "Balanced — flavor and effect" readout give the numbers meaning, and the whole UI shifts hue from cool blue to ember red as it heats
- **Live chamber temperature** — current temp parsed from the status stream, plus a rolling trace chart and a "~40s to ready" heat-up estimate
- **Guided flows** — Stairway / Slow Burn / Send It (or your own): the app steps the setpoint up automatically as you take hits; touching the dial hands control back to you
- **Presets** — Flavor / Balanced / Clouds / Finisher built in, plus save-your-own (temperature + boost offsets in one tap)
- **Session & hit tracking** — draws are detected from the device's auto-shutdown countdown resets (no extra hardware), with subtle haptic cues, and sessions are recorded automatically
- **Stats** — hits today, average draw length, your sweet-spot temperature, 7-day history, hits-by-temperature, recent sessions, JSON export. Stored in localStorage only.
- **Demo mode** — full in-memory device simulator
- **Keep-screen-awake** toggle (Wake Lock API)
- **3× smaller** — dropped the three.js scene; ~78 KB gzipped JS

Still here from Gen 1: battery monitoring & eco-charging controls, heater modes (Off/Heat/Boost/Super Boost), °C/°F, auto-shutdown timer, permanent Bluetooth, last-device latching, installable offline-ready PWA.

## Device Support

- **Venty / Veazy** — full support (primary devices)
- **Volcano / Crafty** — BLE service & characteristic registry in place (UI targets the Venty protocol)

## Local Development

```bash
cd app
npm install
npm run dev       # http://localhost:5173
```

### Testing

```bash
npm test                       # unit tests: protocol, simulator, sessions (vitest)
npm run build
node scripts/smoke.mjs         # Playwright in-browser smoke test of the built app
node scripts/smoke.mjs --soak  # + rides a full demo session: heat-up → draw → stats
```

## Architecture

```
src/
  core/        pure, unit-tested logic — no React, no browser BLE
    protocol.ts    Venty byte protocol: parse/encode, hit detection, temp math
    demoDevice.ts  in-memory Venty that speaks the same byte protocol
    sessions.ts    session records, persistence, stats
    presets.ts     preset model + persistence
    flow.ts        guided temp-stepping plans + progress math
    extraction.ts  bowl extraction model: rate curve, zones, estimates
  providers/   BluetoothProvider (BLE/GATT + demo wiring), DeviceProvider (one shared poll loop)
  hooks/       useDeviceStatus, useSessionTracker, useFlow, useTempTrace, useWakeLock, useDrawHaptics
  components/  Shell (tabs) → Session / Presets / Stats / Settings, TempDial, TempTrace, FlowPanel
```

Deploying to `main` auto-deploys to GitHub Pages (tests run in CI first).

## Tech Stack

- React 19 + TypeScript + Vite, PWA with service worker
- Web Bluetooth API, serialized through a single-command queue
- vitest (core logic) + Playwright (browser smoke/soak)

## Reference

BLE protocol knowledge built from [reactive-volcano-app](https://github.com/firsttris/reactive-volcano-app).
