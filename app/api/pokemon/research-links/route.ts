import { NextResponse } from "next/server";
import type { getPokemonProduct } from "../../../../lib/tcgplayer";

export const dynamic = "force-dynamic";

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const numberSlug = (value: unknown) => {
  const raw = String(value ?? "").trim();
  const variant = raw.match(/^(TG|GG|SV|RC)\s*(\d+)$/i);
  if (variant) return `${variant[1].toLowerCase()}${variant[2]}`;
  return raw.replace(/^[^0-9]*/, "").replace(/^0+(?=\d)/, "");
};
const identityText = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "");
const firstVerified = async (urls: string[], name: string, cardNumber: string) => {
  const normalizedName = identityText(name);
  const normalizedNumber = identityText(cardNumber);
  const checks = await Promise.all(urls.slice(0, 24).map(async (url) => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(900) });
      if (!response.ok) return null;
      const body = identityText(await response.text());
      return body.includes(normalizedName) && body.includes(normalizedNumber) ? url : null;
    } catch {
      return null;
    }
  }));
  return checks.find(Boolean) ?? null;
};

async function resolve(product: Awaited<ReturnType<typeof getPokemonProduct>>) {
  if (!product || !product.name || product.cardNumber == null || !product.episodeName || !product.setCode) return { arca: null, holofile: null };
  const cardNumber = numberSlug(product.cardNumber);
  const name = product.name.toLowerCase();
  const result = { arca: null as string | null, holofile: null as string | null };
  const apiCode = String(product.cardCodeNumber ?? "").match(/^([A-Za-z0-9]+)\s+\d+/)?.[1]?.toLowerCase();
  try {
    const arca = await fetch("https://arcatcg.com/sets", { signal: AbortSignal.timeout(2500) });
    if (arca.ok) {
      const html = await arca.text();
      const setName = slug(product.episodeName ?? "");
      const setCode = slug(product.setCode ?? "");
      const set = [...html.matchAll(/href="\/sets\/([^\"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
        .map(([, path, text]) => ({ path, text: slug(text.replace(/<[^>]+>/g, " ")) }))
        .find((item) => item.text.includes(setName) || item.text.includes(setCode));
      const candidate = set ? `https://arcatcg.com/cards/${set.path}-${cardNumber}` : apiCode ? `https://arcatcg.com/cards/${apiCode}-${cardNumber}` : null;
      if (candidate) result.arca = await firstVerified([candidate], name, cardNumber);
    }
  } catch {}
  try {
    const holo = await fetch("https://holofile.app/pokemon/sets", { next: { revalidate: 86400 }, signal: AbortSignal.timeout(3000) });
    if (holo.ok) {
      const html = await holo.text();
      const setName = slug(product.episodeName ?? "");
      const candidates = [...html.matchAll(/href="(\/pokemon\/sets\/[^\"]+)"[^>]*>([\s\S]*?)<\/a>/gi)]
        .filter(([, , text]) => {
          const normalized = slug(text.replace(/<[^>]+>/g, " "));
          return normalized.includes(setName) || normalized.includes(slug(product.setCode ?? ""));
        })
        .map(([, p]) => `https://holofile.app${p}/${cardNumber}-${slug(product.name)}`);
      const series = slug(product.episodeSeriesName ?? "");
      const rawSet = slug(product.episodeName ?? "");
      const strippedSet = rawSet.replace(/^[a-z0-9]+-/, "");
      const directSets = new Set([rawSet, `${series}-${rawSet}`, `${series}-${strippedSet}`]);
      if (/^tg\d+$/i.test(cardNumber)) directSets.add(`${series}-${strippedSet}-trainer-gallery`);
      for (const directSet of directSets) {
        candidates.unshift(`https://holofile.app/pokemon/sets/${series}/${directSet}/${cardNumber}-${slug(product.name)}`);
      }
      if (apiCode && product.episodeSeriesName && product.episodeName) {
        const setName = slug(product.episodeName.replace(new RegExp(`^${apiCode}\\s+`, "i"), ""));
        candidates.unshift(`https://holofile.app/pokemon/sets/${slug(product.episodeSeriesName)}/${slug(product.episodeSeriesName)}-${setName}/${cardNumber}-${slug(product.name)}`);
      }
      if (/^tg\d+$/i.test(cardNumber) && product.episodeSeriesName && product.episodeName) {
        candidates.unshift(`https://holofile.app/pokemon/sets/${slug(product.episodeSeriesName)}/${slug(product.episodeName)}-trainer-gallery/${cardNumber}-${slug(product.name)}`);
      }
      result.holofile = await firstVerified(candidates, name, cardNumber);
    }
  } catch {}
  return result;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const name = params.get("name");
  const cardNumber = params.get("cardNumber");
  const episodeName = params.get("episodeName");
  const episodeSeriesName = params.get("episodeSeriesName");
  const setCode = params.get("setCode");
  const cardCodeNumber = params.get("cardCodeNumber");
  if (name && cardNumber && episodeName && setCode) {
    return NextResponse.json(await resolve({ name, cardNumber, episodeName, episodeSeriesName, setCode, cardCodeNumber } as unknown as Awaited<ReturnType<typeof getPokemonProduct>>));
  }
  const id = params.get("id");
  if (!id) return NextResponse.json({ arca: null, holofile: null }, { status: 400 });
  const { getPokemonProduct } = await import("../../../../lib/tcgplayer");
  return NextResponse.json(await resolve(await getPokemonProduct(id)));
}
