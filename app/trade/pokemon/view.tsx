import Link from "next/link";
import { searchPokemon } from "../../../lib/tcgplayer";
import { money } from "../../../lib/validation";
import type { PokemonProduct } from "../../../lib/tcgplayer";
import { PokemonSearchForm } from "./search-form";
import { PokemonResearchLinks } from "./research-links";
export async function PokemonBrowser({
  query,
  page,
  refresh,
}: {
  query: string;
  page: number;
  refresh?: string;
}) {
  const results = await searchPokemon(query, page, refresh);
  return (
    <>
      <section className="page-intro">
        <span className="eyebrow">The Pokémon Trading Post</span>
        <h1>Choose a Pokémon card</h1>
        <p>Search TCGplayer or start with a few explorer recommendations.</p>
      </section>
      <PokemonSearchForm query={query} />
      <p className="data-note">{results.source}</p>
      <section className="pokemon-grid">
        {results.products.map((p: PokemonProduct) => (
          <article className="pokemon-card" key={p.id}>
            <Link href={`/trade/pokemon/${p.id}`}>
              <div className="pokemon-image">
                <img src={p.imageUrl} alt="" />
              </div>
              <h2>
                {p.name} {p.cardCodeNumber && <small>#{p.cardCodeNumber}</small>}
              </h2>
              <p>Market Price</p>
              <strong>{money(p.marketPriceCents)}</strong>
            </Link>
            <div className="detail-links">
              <PokemonResearchLinks product={p} />
            </div>
          </article>
        ))}
      </section>
      {results.totalPages > 1 && (
        <nav className="pagination" aria-label="Search results pages">
          {results.page > 1 && (
            <Link
              href={`/trade/pokemon?q=${encodeURIComponent(query)}&page=${results.page - 1}`}
            >
              ← Previous
            </Link>
          )}
          <span>
            Page {results.page} of {results.totalPages}
          </span>
          {results.page < results.totalPages && (
            <Link
              href={`/trade/pokemon?q=${encodeURIComponent(query)}&page=${results.page + 1}`}
            >
              Next →
            </Link>
          )}
        </nav>
      )}
      <p className="trade-post-back">
        <Link className="text-link" href="/trade">
          ← Back to Trading Post
        </Link>
      </p>
    </>
  );
}
