import fs from "node:fs";
import { GET } from "../app/api/pokemon/research-links/route.ts";

const backup = fs.readFileSync(".migration-backups/aiven-defaultdb-2026-12-19.sql", "utf8");
const holdings = [...backup.matchAll(/'pokemon_card','','([^']+)','([^']+)'/g)]
  .map((m) => ({ id: m[1], holdingName: m[2] }))
  .filter((x, i, all) => all.findIndex((y) => y.id === x.id) === i);
const only = process.env.POKEMON_RESEARCH_IDS?.split(",") ?? null;
const selected = only ? holdings.filter((x) => only.includes(x.id)) : holdings;
const headers = { "X-RapidAPI-Key": process.env.POKEMON_API_KEY ?? "", "X-RapidAPI-Host": "pokemon-tcg-api.p.rapidapi.com" };

let passed = 0;
for (const holding of selected) {
  process.stdout.write(`Testing ${holding.id} ${holding.holdingName} ... `);
  const api = await fetch(`https://pokemon-tcg-api.p.rapidapi.com/cards/${holding.id}`, { headers, signal: AbortSignal.timeout(10000) });
  const product = (await api.json()).data;
  const params = new URLSearchParams({
    name: product.name,
    cardNumber: String(product.card_number ?? ""),
    episodeName: product.episode?.name ?? "",
    episodeSeriesName: product.episode?.series?.name ?? "",
    setCode: product.episode?.code ?? "",
    cardCodeNumber: product.card_code_number ?? "",
  });
  const response = await GET(new Request(`http://localhost/api/pokemon/research-links?${params}`));
  const links = await response.json();
  if (links.arca || links.holofile) passed += 1;
  console.log(`${links.arca || links.holofile ? "PASS" : "FAIL"} | Arca: ${links.arca ?? "—"} | Holofile: ${links.holofile ?? "—"}`);
}
console.log(`\n${passed}/${selected.length} cards have at least one verified research link.`);
