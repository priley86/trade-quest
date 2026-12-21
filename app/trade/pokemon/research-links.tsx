"use client";
import { useEffect, useState } from "react";

export function PokemonResearchLinks({ product }: { product: { name: string; cardNumber: number | null; episodeName: string | null; episodeSeriesName: string | null; setCode?: string | null; cardCodeNumber: string } }) {
  const [links, setLinks] = useState<{ arca: string | null; holofile: string | null } | null>(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      for (let attempt = 0; attempt < 2 && active; attempt += 1) {
        try {
          const params = new URLSearchParams({
            name: product.name,
            cardNumber: String(product.cardNumber ?? ""),
            episodeName: product.episodeName ?? "",
            episodeSeriesName: product.episodeSeriesName ?? "",
            setCode: product.setCode ?? "",
            cardCodeNumber: product.cardCodeNumber,
          });
          const response = await fetch(`/api/pokemon/research-links?${params}`, {
            cache: "no-store",
          });
          if (response.ok) {
            const value = await response.json();
            if (active && (value.arca || value.holofile)) setLinks(value);
            return;
          }
        } catch {
          if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 400));
        }
      }
    };
    void load();
    return () => { active = false; };
  }, [product]);
  if (!links) return null;
  return <>{links.arca && <a className="text-link" href={links.arca} target="_blank" rel="noreferrer">View Near Mint history on Arca TCG ↗</a>}{links.holofile && <a className="text-link" href={links.holofile} target="_blank" rel="noreferrer">Compare conditions on Holofile ↗</a>}</>;
}
