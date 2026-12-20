// Fills the test database (through the DEMO API on port 8100) with made-up sample data, so the pictures made by
// screenshots.js show full pages: prices, 10 option days, backtests, saved strategies, alerts and a practice trade.
// Returns what to put in the browser's localStorage so each page opens with its finished run.
const NIFTY_50 = { universe: "nifty50", top_n: 10, hold_rank: 15 };

// "2026-11-16" for a Date.
const iso = (date) => date.toLocaleDateString("en-CA");

// Fill everything in; `request` is Playwright's request helper.
export async function makeSampleData(request, baseURL) {
  // Ask the API; a refusal stops with its message.
  async function api(path, body) {
    const url = `${baseURL}/api/${path}`;
    const answer = body === undefined ? await request.get(url) : await request.post(url, { data: body });
    if (!answer.ok()) throw new Error(`${path}: ${answer.status()} ${await answer.text()}`);
    return answer.json();
  }
  // Follow a background job until it is done; returns its id and result.
  async function job(path, body) {
    const { job_id: id } = await api(path, body);
    for (let i = 0; i < 400; i += 1) {
      const state = await api(`jobs/${id}`);
      if (state.finished) {
        if (state.status !== "done") throw new Error(`${path}: ${state.status} ${state.error}`);
        return { id, result: state.result };
      }
      await new Promise((resolve) => { setTimeout(resolve, 300); });
    }
    throw new Error(`${path}: not finished after 2 minutes`);
  }

  // prices and option minutes (the last 14 days, so about 10 trading days)
  const end = new Date(Date.now() - 86_400_000);
  const start = new Date(end.getTime() - 13 * 86_400_000);
  await job("downloader/expired", { underlying: "NIFTY", start: iso(start), end: iso(end), expiry_flag: "weekly", width: 10 });
  const momentum = { ...(await api("momentum/options")).defaults, ...NIFTY_50, start: "2023-01-02" };
  await job("momentum/sync-prices", { settings: momentum });

  // one finished run per backtester, saved in the Strategy Library
  const form = { ...(await api("backtest/options")).form, skip_expiry_day: false };
  const options = await job("backtest/run", { form });
  const saved = await api("backtest/strategies", { name: "9:20 short straddle", form, run_id: options.result.run_id });
  const signalsForm = (await api("signals/options")).form;
  const signals = await job("signals/run", { form: signalsForm });
  await api("signals/strategies", { name: "EMA 9 / 21 cross", form: signalsForm, auto: false, run_id: signals.result.run_id });
  const portfolio = await job("momentum/backtest", { settings: momentum, allow_missing: true });
  await api("momentum/strategies", { name: "Momentum top 10", settings: momentum });
  const etfSettings = (await api("etf/options")).defaults;
  const etf = await job("etf/backtest", { settings: etfSettings });
  const sweep = await job("etf/sweep", { settings: etfSettings });

  // a practice trade in the simulator: sell a straddle at 09:20, close it at 14:00, save the session
  const days = (await api("simulator/days")).days;
  const day = days.at(-1).day || days.at(-1).date || days.at(-1);
  let sim = await api("simulator/live", { underlying: "NIFTY", day, start: "09:20" });
  const token = sim.token;
  const strike = sim.atm;
  for (const type of ["CE", "PE"]) {
    await api(`simulator/live/${token}/order`, { side: "SELL", option_type: type, strike, lots: 1, sl: 0, target: 0 });
  }
  sim = await api(`simulator/live/${token}/clock`, { time: "14:00" });
  await api(`simulator/live/${token}/exit`, {});
  await api(`simulator/live/${token}/save`, {});

  // two price alerts, and the straddle deployed for paper trading
  await api("telegram/alerts", { symbol: "NIFTY", condition: "ABOVE", target: 26000 });
  await api("telegram/alerts", { symbol: "RELIANCE", condition: "BELOW", target: 1200 });
  await api("live/deploy", { strategy_id: saved.id, lots_multiplier: 1, max_loss_rs: 3000, confirm: true });

  return {
    "marketlens:backtest-job": options.id, "marketlens:signals-job": signals.id, "marketlens:momentum-job": portfolio.id,
    "marketlens:momentum-settings": momentum, "marketlens:etf-job": etf.id, "marketlens:etf-sweep-job": sweep.id,
    "marketlens:sim-token": token,
  };
}
