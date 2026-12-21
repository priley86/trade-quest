import fs from "node:fs";

const backup = fs.readFileSync(".migration-backups/aiven-defaultdb-2026-12-19.sql", "utf8");
const holdings = [...backup.matchAll(/'pokemon_card','','([^']+)','([^']+)'/g)]
  .map((m) => ({ id: m[1], holdingName: m[2] }))
  .filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i);
const only = process.env.POKEMON_RESEARCH_IDS?.split(",") ?? null;
const selectedHoldings = only ? holdings.filter((x) => only.includes(x.id)) : holdings;
const apiHeaders = { "X-RapidAPI-Key": process.env.POKEMON_API_KEY, "X-RapidAPI-Host": "pokemon-tcg-api.p.rapidapi.com", Accept: "application/json" };
const norm = (v) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const slug = (v) => norm(v).replace(/ /g, "-");
const cardNumber = (v) => { const raw = String(v ?? "").trim(); const variant = raw.match(/^(TG|GG|SV|RC)\s*(\d+)$/i); return variant ? `${variant[1].toLowerCase()}${variant[2]}` : raw.replace(/^[^0-9]*/, "").replace(/^0+(?=\d)/, ""); };

async function catalog(url, prefix) {
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`${prefix} catalog HTTP ${r.status}`);
  const html = await r.text();
  const re = prefix === "arca" ? /href="\/sets\/([^\"]+)"[^>]*>([\s\S]*?)<\/a>/gi : /href="(\/pokemon\/sets\/[^\"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  return [...html.matchAll(re)].map((m) => ({ path: m[1], text: norm(m[2].replace(/<[^>]+>/g, " ")) }));
}
function candidates(product, sets, prefix) {
  const setName = norm(product.episode?.name);
  const code = norm(product.episode?.code).replace(/ /g, "");
  const tokens = setName.split(" ").filter((x) => x.length > 2 && !["the", "and"].includes(x));
  const discovered = sets.map((s) => ({ ...s, score: (code && s.text.includes(code) ? 10 : 0) + tokens.filter((t) => s.text.includes(t)).length }))
    .filter((s) => s.score > 0).sort((a, b) => b.score - a.score)
    .map((s) => prefix === "arca" ? `https://arcatcg.com/cards/${s.path}-${cardNumber(product.card_number)}` : `https://holofile.app${s.path}/${cardNumber(product.card_number)}-${slug(product.name)}`);
  if (prefix !== "holofile") return discovered;
  const series = slug(product.episode?.series?.name ?? product.episode?.series_name ?? "");
  const rawSet = slug(product.episode?.name ?? "");
  const strippedSet = rawSet.replace(/^[a-z0-9]+-/, "");
  const directSets = new Set([rawSet, `${series}-${rawSet}`, `${series}-${strippedSet}`]);
  if (/^tg\d+$/i.test(cardNumber(product.card_number))) directSets.add(`${series}-${strippedSet}-trainer-gallery`);
  const direct = [...directSets].map((set) => `https://holofile.app/pokemon/sets/${series}/${set}/${cardNumber(product.card_number)}-${slug(product.name)}`);
  return [...direct, ...discovered];
}
async function verify(url, product) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) return false;
  const body = norm(await r.text());
  return body.includes(norm(product.name)) && body.includes(cardNumber(product.card_number));
}

(async () => {
  const [arcaSets, holoSets] = await Promise.all([catalog("https://arcatcg.com/sets", "arca"), catalog("https://holofile.app/pokemon/sets", "holofile")]);
  let passed = 0;
  for (const holding of selectedHoldings) {
    process.stdout.write(`Testing ${holding.id} ${holding.holdingName} ... `);
    const api = await fetch(`https://pokemon-tcg-api.p.rapidapi.com/cards/${holding.id}`, { headers: apiHeaders, signal: AbortSignal.timeout(10000) });
    const product = (await api.json())?.data;
    const arca = (await Promise.all(candidates(product, arcaSets, "arca").map(async (u) => (await verify(u, product)) ? u : null))).find(Boolean) ?? null;
    const holo = (await Promise.all(candidates(product, holoSets, "holofile").map(async (u) => (await verify(u, product)) ? u : null))).find(Boolean) ?? null;
    const ok = Boolean(arca || holo);
    if (ok) passed++;
    console.log(`${ok ? "PASS" : "FAIL"} | Arca: ${arca ?? "—"} | Holofile: ${holo ?? "—"}`);
  }
  console.log(`\n${passed}/${selectedHoldings.length} cards have at least one verified research link.`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
