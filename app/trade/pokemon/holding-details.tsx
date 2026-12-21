import { getPokemonProduct, type PokemonProduct } from "../../../lib/tcgplayer";
import { PokemonResearchLinks } from "./research-links";

async function resolveArcaUrl(product: PokemonProduct) {
  if (!product.setCode || product.cardNumber == null || !product.episodeName) return null;
  const tcgSlug = product.links.tcgplayer?.toLowerCase() ?? "";
  const cardNameSlug = product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (tcgSlug && !tcgSlug.includes(cardNameSlug)) return null;
  const cardNumber = String(product.cardNumber)
    .replace(/^[^0-9]*/, "")
    .replace(/^0+(?=\d)/, "");
  try {
    const response = await fetch("https://arcatcg.com/sets", {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const html = await response.text();
    const code = product.setCode.toLowerCase();
    const name = product.episodeName.toLowerCase();
    const candidates = [...html.matchAll(/href="\/sets\/([^\"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
      .filter(([, , text]) => {
        const normalized = text.replace(/<[^>]+>/g, " ").toLowerCase();
        return normalized.includes(name) || new RegExp(`\\b${code}\\b`, "i").test(normalized);
      })
      .map(([, slug]) => `https://arcatcg.com/cards/${slug}-${cardNumber}`);
    for (const url of candidates) {
      const cardResponse = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (cardResponse.ok) {
        const cardHtml = (await cardResponse.text()).toLowerCase();
        if (cardHtml.includes(product.name.toLowerCase())) return url;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function resolveHolofileUrl(product: PokemonProduct) {
  if (!product.setCode || product.cardNumber == null || !product.name) return null;
  const tcgSlug = product.links.tcgplayer?.toLowerCase() ?? "";
  const cardNameSlug = product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (tcgSlug && !tcgSlug.includes(cardNameSlug)) return null;
  const cardNumber = String(product.cardNumber).replace(/^[^0-9]*/, "").replace(/^0+(?=\d)/, "");
  const cardSlug = product.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  try {
    const response = await fetch("https://holofile.app/pokemon/sets", { next: { revalidate: 86400 }, signal: AbortSignal.timeout(3000) });
    if (!response.ok) return null;
    const html = await response.text();
    const code = product.setCode.toLowerCase();
    const name = product.episodeName?.toLowerCase() ?? "";
    const candidates = [...html.matchAll(/href="(\/pokemon\/sets\/[^\"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
      .filter(([, , text]) => {
        const normalized = text.replace(/<[^>]+>/g, " ").toLowerCase();
        return new RegExp(`\\b${code}\\b`, "i").test(normalized) || (name && normalized.includes(name));
      })
      .map(([, path]) => `https://holofile.app${path}/${cardNumber}-${cardSlug}`);
    for (const url of candidates) {
      const cardResponse = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (cardResponse.ok) {
        const cardHtml = (await cardResponse.text()).toLowerCase();
        if (cardHtml.includes(product.name.toLowerCase())) return url;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function PokemonHoldingDetails({ id }: { id: string }) {
  const product = await getPokemonProduct(id);
  if (!product) return null;
  return <PokemonHoldingSnapshot product={product} id={id} />;
}

function PokemonHoldingSnapshot({ product, id }: { product: PokemonProduct; id: string }) {
  const query = [
    product.name,
    product.episodeName,
    product.cardCodeNumber,
    product.cardNumber == null ? null : `#${product.cardNumber}`,
  ]
    .filter(Boolean)
    .join(" ");
  const tcgplayerUrl =
    product.links.tcgplayer ||
    `https://www.tcgplayer.com/search/pokemon/product?q=${encodeURIComponent(query)}&view=grid&productLineName=pokemon`;
  return (
    <>
      <h2>Card details</h2>
      <dl className="snapshot-grid">
        <div><dt>Card code</dt><dd>{product.cardCodeNumber || "—"}</dd></div>
        <div><dt>Card number</dt><dd>{product.cardNumber ?? "—"}</dd></div>
        <div><dt>Episode</dt><dd>{product.episodeName || "—"}</dd></div>
        <div><dt>Released</dt><dd>{product.episodeReleasedAt || "—"}</dd></div>
        <div><dt>Series</dt><dd>{product.episodeSeriesName || "—"}</dd></div>
        <div><dt>Rarity</dt><dd>{product.rarity || "—"}</dd></div>
      </dl>
      <div className="detail-links">
        <PokemonResearchLinks product={product} />
        <a className="text-link" href={tcgplayerUrl} target="_blank" rel="noreferrer">
          Review card on TCGplayer ↗
        </a>
      </div>
    </>
  );
}
