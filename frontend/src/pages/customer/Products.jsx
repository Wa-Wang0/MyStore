import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/client.js";
import { useAsync } from "../../api/useAsync.js";
import { EmptyState, ErrorBox } from "../../components/Feedback.jsx";
import ProductCard from "../../components/ProductCard.jsx";
import { ProductGridSkeleton } from "../../components/Skeletons.jsx";
import { useDocumentTitle } from "../../hooks/useDocumentTitle.js";

const SORTS = ["price_asc", "price_desc"];
const SORT_LABELS = { price_asc: "Price: low to high", price_desc: "Price: high to low" };

export default function Products() {
  useDocumentTitle("Shop");
  const [params, setParams] = useSearchParams();
  const search = params.get("search") ?? "";
  const category = params.get("category") ?? "";
  const rawSort = params.get("sort") ?? "";
  const sort = SORTS.includes(rawSort) ? rawSort : "";

  // The text box updates instantly; the URL (and the request) follow 300 ms later.
  const [searchText, setSearchText] = useState(search);

  function updateParams(changes) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true }
    );
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchText.trim() !== search) updateParams({ search: searchText.trim() });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const categories = useAsync(() => api.categories(), []);
  const products = useAsync(() => api.products({ search, category, sort }), [search, category, sort]);

  const hasFilters = Boolean(search || category || sort);
  const activeCategory = categories.data?.find((c) => String(c.id) === category);

  function clearFilters() {
    setSearchText("");
    setParams({}, { replace: true });
  }

  function removeFilter(key) {
    if (key === "search") setSearchText("");
    updateParams({ [key]: "" });
  }

  return (
    <section aria-labelledby="shop-title">
      <div className="shop-head">
        <h1 id="shop-title">Shop</h1>
        <p className="shop-sub">Coffee, pastries, tea and pantry extras — brewed and baked in small batches.</p>
      </div>

      <div className="filters-panel">
        <div className="filter-categories">
          <span className="label" id="category-label">Category</span>
          <div className="pill-group" role="group" aria-labelledby="category-label">
            <button type="button" className={`pill${category ? "" : " is-active"}`}
              aria-pressed={!category} onClick={() => updateParams({ category: "" })}>
              All
            </button>
            {categories.data?.map((c) => (
              <button key={c.id} type="button"
                className={`pill${String(c.id) === category ? " is-active" : ""}`}
                aria-pressed={String(c.id) === category}
                onClick={() => updateParams({ category: String(c.id) })}>
                {c.name}
              </button>
            ))}
          </div>
        </div>
        <div className="filters">
          <div className="field field-search">
            <label htmlFor="search">Search by name</label>
            <input id="search" type="search" placeholder="e.g. coffee" value={searchText}
              onChange={(e) => setSearchText(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="sort">Sort by price</label>
            <select id="sort" value={sort} onChange={(e) => updateParams({ sort: e.target.value })}>
              <option value="">Default</option>
              <option value="price_asc">Low to High</option>
              <option value="price_desc">High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {hasFilters && (
        <div className="filter-chips">
          {search && (
            <span className="chip">
              Search: “{search}”
              <button type="button" onClick={() => removeFilter("search")} aria-label="Remove search filter">×</button>
            </span>
          )}
          {activeCategory && (
            <span className="chip">
              {activeCategory.name}
              <button type="button" onClick={() => removeFilter("category")} aria-label={`Remove ${activeCategory.name} filter`}>×</button>
            </span>
          )}
          {sort && (
            <span className="chip">
              {SORT_LABELS[sort]}
              <button type="button" onClick={() => removeFilter("sort")} aria-label="Remove sort filter">×</button>
            </span>
          )}
          <button type="button" className="link-clear" onClick={clearFilters}>Clear all</button>
        </div>
      )}

      {products.error && (
        <ErrorBox error={products.error} onRetry={products.error.status === 400 ? undefined : products.reload}>
          {hasFilters && (
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>Clear filters</button>
          )}
        </ErrorBox>
      )}

      {products.loading && !products.data && !products.error && (
        <ProductGridSkeleton count={8} />
      )}

      {products.data && products.data.length === 0 && (
        <EmptyState title="No products match your search">
          <p>Try a different name or category.</p>
          {hasFilters && <button type="button" className="btn btn-secondary" onClick={clearFilters}>Clear filters</button>}
        </EmptyState>
      )}

      {products.data && products.data.length > 0 && (
        <>
          <div className="shop-toolbar">
            <p className="result-count" aria-live="polite">
              {products.data.length} {products.data.length === 1 ? "product" : "products"}
            </p>
          </div>
          <div className="product-grid" aria-busy={products.loading}>
            {products.data.map((product) => <ProductCard key={product.id} product={product} />)}
          </div>
        </>
      )}
    </section>
  );
}
