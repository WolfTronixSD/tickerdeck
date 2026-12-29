// S&P 500 company financials from each company's latest 10-K (SEC EDGAR numbers), for the S&P 500 screener in GoldRabbit.
// Sources (both free, open data on GitHub):
//   https://github.com/datasets/s-and-p-500-companies-financials  (revenue, net income, assets, equity, cash flow per 10-K)
//   https://github.com/datasets/s-and-p-500-companies             (GICS sector, so Financials can be left out)
// Writes sp500_fin.json in the repo root. Run by .github/workflows/sp500-fin.yml each week. Keeps the old file if the data looks wrong.
import { writeFileSync } from "node:fs";

const FIN = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies-financials/main/data/constituents-financials.csv";
const CON = "https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv";

function csv(text) { // RFC 4180: quoted fields may hold commas, quotes ("") and newlines
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  const head = rows.shift().map(h => h.trim());
  return rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? "").trim()])));
}
async function get(u) { for (let i = 0; ; i++) { try { const r = await fetch(u); if (!r.ok) throw new Error("HTTP " + r.status); return await r.text(); } catch (e) { if (i >= 2) throw new Error(u + ": " + e.message); await new Promise(z => setTimeout(z, 3000)); } } }

const num = v => v === "" || v == null || !isFinite(+v) ? null : +v;
const m = v => v == null ? null : Math.round(v / 1e5) / 10; // dollars → $ millions, 1 decimal

const fin = csv(await get(FIN)), con = csv(await get(CON));
const sector = Object.fromEntries(con.map(r => [r.Symbol, r["GICS Sector"]]));
const byCik = new Map(); // one company per CIK: GOOGL/GOOG, FOXA/FOX, NWSA/NWS file one 10-K
for (const r of fin) {
  const s = r.Symbol; if (!s) continue;
  const cik = (r.CIK || s).replace(/^0+/, "");
  const prev = byCik.get(cik); if (prev) { prev.alt = (prev.alt ? prev.alt + " " : "") + s; continue; }
  byCik.set(cik, {
    s, n: r.Name, sec: sector[s] || "", ind: r.Sector || "", fy: r["Fiscal Year End"] || "", f: r["10-K Filed"] || "", cik,
    rev: m(num(r.Revenue)), oi: m(num(r["Operating Income"])), ni: m(num(r["Net Income"])), ta: m(num(r["Total Assets"])),
    se: m(num(r["Stockholders Equity"])), ocf: m(num(r["Operating Cash Flow"])), eps: num(r["EPS Diluted"]),
  });
}
const cos = [...byCik.values()].sort((a, b) => a.s.localeCompare(b.s));
const full = cos.filter(c => c.rev != null && c.ni != null && c.ta != null && c.se != null && c.ocf != null).length;
const tickers = fin.length;
if (cos.length < 450 || full < 350 || cos.filter(c => c.sec).length < 400) { console.error(`Data looks wrong (${cos.length} companies, ${full} complete); keeping the old file.`); process.exit(1); }
const latest = cos.map(c => c.f).filter(Boolean).sort().at(-1);
writeFileSync("sp500_fin.json", JSON.stringify({ latestFiling: latest, tickers, count: cos.length, units: "USD millions", cos }) + "\n");
console.log(`sp500_fin.json: ${tickers} tickers, ${cos.length} companies, ${full} with every number, newest 10-K ${latest}`);
