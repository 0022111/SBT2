/**
 * In-browser smoke test: drives the built app in demo mode with Playwright.
 * Usage: npm run build && node scripts/smoke.mjs
 * Screenshots land in scripts/shots/.
 */
import { chromium } from "playwright";
import { preview } from "vite";
import { mkdirSync } from "node:fs";

const SHOTS = new URL("./shots/", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

const failures = [];
const check = (name, cond, extra = "") => {
  const ok = Boolean(cond);
  console.log(`${ok ? "✅" : "❌"} ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures.push(name);
};

const server = await preview({ preview: { port: 4173 } });
const base = "http://localhost:4173/SBT2/";

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
});

const consoleErrors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
page.on("pageerror", (err) => consoleErrors.push(String(err)));

// Pre-seed session history so the stats screen has data to render.
const now = Date.now();
const seedSessions = [0, 1, 2, 4, 6].map((daysAgo, i) => {
  const start = now - daysAgo * 86_400_000 - 3_600_000;
  const temps = [185, 185, 190, 196, 205];
  return {
    id: `seed-${i}`,
    deviceName: "VENTY (Demo)",
    demo: true,
    startedAt: start,
    endedAt: start + 8 * 60_000,
    hits: Array.from({ length: 3 + i }, (_, h) => ({
      start: start + h * 45_000,
      durationMs: 3500 + h * 800,
      tempC: temps[i],
    })),
    peakTempC: temps[i] + 5,
  };
});
await page.addInitScript((sessions) => {
  window.localStorage.setItem("sbt2.v2.sessions", JSON.stringify(sessions));
}, seedSessions);

try {
  /* ── connect screen ── */
  await page.goto(base);
  await page.waitForSelector(".connect__logo");
  check("connect screen renders", await page.isVisible(".connect__logo"));
  check(
    "demo button present",
    await page.isVisible("text=Try demo mode")
  );
  await page.screenshot({ path: SHOTS + "01-connect.png" });

  /* ── demo session ── */
  await page.click("text=Try demo mode");
  await page.waitForSelector(".dial__value", { timeout: 5000 });
  check("dashboard renders after demo connect", true);
  check("demo badge shown", await page.isVisible(".shell__demo-pill"));
  const idleTemp = await page.textContent(".dial__value");
  check("dial shows target temp when idle", idleTemp?.trim() === "185", `got ${idleTemp}`);
  check("battery pill shows", (await page.textContent(".shell__header-right .pill"))?.includes("%"));
  await page.screenshot({ path: SHOTS + "02-session-idle.png" });

  /* fine adjust + */
  await page.click('button[aria-label="Increase temperature"]');
  await page.waitForTimeout(700); // next poll reflects device state
  const bumped = await page.textContent(".dial__value");
  check("plus button bumps setpoint", bumped?.trim() === "186", `got ${bumped}`);

  /* heater on */
  await page.click(".session__power");
  await page.waitForSelector(".session__power--on", { timeout: 3000 });
  await page.waitForSelector(".dial__badge--heating", { timeout: 3000 });
  check("power button turns heater on", true);
  await page.waitForTimeout(4000); // let the sim heat a bit
  const heatingTemp = Number(await page.textContent(".dial__value"));
  check("live temp rises while heating", heatingTemp > 23 && heatingTemp < 186, `now at ${heatingTemp}`);
  check("session strip is live", await page.isVisible(".session__live-item"));
  await page.screenshot({ path: SHOTS + "03-session-heating.png" });

  check("temperature trace renders while heating", await page.isVisible(".trace"));
  const bowlIdle = await page.textContent(".bowl__status");
  check("bowl meter starts fresh", bowlIdle?.includes("fresh") ?? false, bowlIdle?.trim());

  /* guided flow */
  await page.click(".flow__chip:has-text('Stairway')");
  await page.waitForTimeout(700);
  check("flow activates with progress strip", await page.isVisible(".flow__status"));
  const subline = await page.textContent(".dial__subline");
  check("flow sets its start temperature", subline?.includes("175") ?? false, subline?.trim());
  await page.click(".flow__chip--gear");
  check("custom flow editor opens", await page.isVisible(".flow__editor"));
  await page.click(".flow__chip--gear");
  await page.click(".flow__stop");
  await page.waitForTimeout(300);
  check("flow stops on demand", !(await page.isVisible(".flow__status")));

  /* boost mode */
  await page.click("text=Super Boost");
  await page.waitForTimeout(700);
  check("super boost mode activates", await page.isVisible(".session__mode--active"));
  await page.click("text=Super Boost"); // back to standard

  /* ── soak: ride a full session through heat-up, a draw, and stats ── */
  if (process.argv.includes("--soak")) {
    console.log("… soak: waiting for setpoint (sim heats ~3°C/s)");
    await page.waitForSelector(".dial__badge--ready", { timeout: 120_000 });
    check("setpoint reached", true);
    await page.screenshot({ path: SHOTS + "07-ready.png" });

    console.log("… soak: waiting for a simulated draw");
    await page.waitForSelector(".dial__badge--hit", { timeout: 60_000 });
    check("draw detected live", true);
    await page.screenshot({ path: SHOTS + "08-draw.png" });

    await page.waitForSelector(".dial__badge--hit", {
      state: "detached",
      timeout: 30_000,
    });
    const hitText = await page.textContent(".session__live");
    check("session strip counted the hit", /[1-9]\s*hit/.test(hitText ?? ""), hitText?.trim());

    const bowlUsed = await page.textContent(".bowl__status");
    check("bowl meter accumulated extraction", /\d+% spent/.test(bowlUsed ?? ""), bowlUsed?.trim());
    await page.click(".bowl__new");
    await page.waitForTimeout(300);
    const bowlReset = await page.textContent(".bowl__status");
    check("new bowl resets the meter", bowlReset?.includes("fresh") ?? false, bowlReset?.trim());

    // heater off finalizes the session; it must appear in stats
    await page.click(".session__power");
    await page.waitForTimeout(700);
    await page.click(".shell__tab:has-text('Stats')");
    await page.waitForSelector(".stats__tile");
    const sessions = await page
      .locator(".stats__tile:has-text('sessions') .stats__tile-value")
      .textContent();
    check("live session persisted to stats", Number(sessions) === 6, `${sessions} sessions`);
    await page.screenshot({ path: SHOTS + "09-stats-after-session.png" });
    await page.click(".shell__tab:has-text('Session')");
    await page.waitForTimeout(300);
  }

  /* ── presets ── */
  await page.click(".shell__tab:has-text('Presets')");
  await page.waitForSelector(".preset");
  const presetCount = await page.locator(".preset").count();
  check("built-in presets render", presetCount >= 5, `${presetCount} cards`);
  await page.click(".preset:has-text('Clouds')");
  await page.waitForTimeout(700);
  check("preset apply marks active", await page.isVisible(".preset--active"));
  await page.screenshot({ path: SHOTS + "04-presets.png" });

  // back to session: dial should now show 196 (preset applied while heater on → current temp shown; check via settings later instead)
  /* ── stats ── */
  await page.click(".shell__tab:has-text('Stats')");
  await page.waitForSelector(".stats__tile");
  const sessionCount = await page
    .locator(".stats__tile:has-text('sessions') .stats__tile-value")
    .textContent();
  check("stats totals computed from seeded history", Number(sessionCount) >= 5, `${sessionCount} sessions`);
  check("bowls-today tile renders", await page.isVisible(".stats__tile:has-text('bowl')"));
  check("7-day chart renders", await page.isVisible(".stats__chart"));
  check("recent sessions list renders", (await page.locator(".stats__session-row").count()) >= 5);
  check("export button present", await page.isVisible("text=Export JSON"));
  await page.screenshot({ path: SHOTS + "05-stats.png" });

  /* ── settings ── */
  await page.click(".shell__tab:has-text('Settings')");
  await page.waitForSelector(".settings__group");
  await page.click(".settings__unit-seg .seg__opt:has-text('°F')");
  await page.waitForTimeout(800);
  await page.click(".seg__opt:text-is('L')");
  check(
    "bowl size calibration toggles",
    await page.locator(".seg__opt--active:text-is('L')").isVisible()
  );
  await page.screenshot({ path: SHOTS + "06-settings.png" });

  await page.click(".shell__tab:has-text('Session')");
  await page.waitForSelector(".dial__unit");
  const unit = await page.textContent(".dial__unit");
  check("unit toggle propagates to dial", unit?.includes("F"), `unit ${unit}`);

  /* disconnect */
  await page.click('button[aria-label="Disconnect"]');
  await page.waitForSelector(".connect__logo", { timeout: 3000 });
  check("disconnect returns to connect screen", true);

  const realErrors = consoleErrors.filter(
    (e) => !e.includes("manifest") && !e.includes("Failed to load resource")
  );
  check("no console errors", realErrors.length === 0, realErrors.join(" | "));
} finally {
  await browser.close();
  await server.close();
}

if (failures.length) {
  console.error(`\n${failures.length} smoke check(s) failed`);
  process.exit(1);
}
console.log("\nAll smoke checks passed");
