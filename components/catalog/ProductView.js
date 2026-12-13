'use client';

import { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useVariant } from '@/hooks/useVariant';
import { useCatalogTree } from '@/hooks/useCatalogTree';
import { useCartStore } from '@/stores/cartStore';
import { useUIStore } from '@/stores/uiStore';
import { findNode, findAncestors, canonicalPath } from '@/lib/catalogNodeTree';
import { slugify } from '@/lib/slugify';
import { Breadcrumbs } from './Breadcrumbs';
import { QuantityInput } from './QuantityInput';
import { VariantsTable } from './VariantsTable';
import { StickyBuyBar } from './StickyBuyBar';

function useBreadcrumbNodes(tree, nodeId) {
  return useMemo(() => {
    if (!tree || nodeId == null) return { node: null, ancestors: [] };
    const node = findNode(tree, nodeId);
    if (!node) return { node: null, ancestors: [] };
    return { node, ancestors: findAncestors(tree, nodeId) };
  }, [tree, nodeId]);
}

function PriceTiers({ tiers }) {
  if (tiers.length === 0) return null;
  return (
    <table className="mt-6 w-full text-sm">
      <tbody>
        {tiers.map((tier) => (
          <tr key={tier.label} className="border-b border-border">
            <td className="py-2 text-text-muted">{tier.label}</td>
            <td className="py-2 text-right font-semibold text-text-primary">
              ${tier.price.toFixed(2)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// initialData: the raw variant fetched on the server, so the page's HTML
// already carries the product (search engines, first paint).
export function ProductView({ variantId, initialData }) {
  const numericId = Number(variantId);
  const { data: variant, isLoading, isError } = useVariant(numericId, initialData);
  const { data: tree } = useCatalogTree();
  const { node, ancestors } = useBreadcrumbNodes(tree, variant?.nodeId);
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const addToCartButtonRef = useRef(null);
  const addItem = useCartStore((state) => state.addItem);
  const openCartDrawer = useUIStore((state) => state.openCartDrawer);

  if (isLoading) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="aspect-square animate-pulse rounded-lg bg-button-secondary-bg" />
          <div className="space-y-4">
            <div className="h-8 w-3/4 animate-pulse rounded bg-button-secondary-bg" />
            <div className="h-4 w-1/3 animate-pulse rounded bg-button-secondary-bg" />
            <div className="h-24 w-full animate-pulse rounded bg-button-secondary-bg" />
          </div>
        </div>
      </main>
    );
  }

  if (isError || !variant) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-10">
        <p className="text-text-muted">We couldn&apos;t find that product.</p>
        <Link href="/search" className="mt-2 inline-block text-primary hover:text-primary-hover">
          Browse all products
        </Link>
      </main>
    );
  }

  const firstTier = variant.priceTiers[0];
  const stickyPriceLabel = firstTier ? `$${firstTier.price.toFixed(2)}` : null;

  // `quantity` starts at 1 before the variant has loaded; never below the minimum.
  const orderQuantity = Math.max(quantity, variant.minQuantity);

  function handleAddToCart() {
    if (!variant.available) return;
    addItem(numericId, orderQuantity);
    openCartDrawer();
  }

  const breadcrumbItems = [
    { label: 'Home', href: '/' },
    ...ancestors.map((ancestor) => ({
      label: ancestor.name,
      href: `/category/${canonicalPath(tree, ancestor.id).join('/')}`,
    })),
    ...(node
      ? [{ label: node.name, href: `/category/${canonicalPath(tree, node.id).join('/')}` }]
      : []),
    { label: variant.title },
  ];

  return (
    <>
    <main className="mx-auto max-w-6xl px-6 py-10 pb-24 lg:pb-0">
      <Breadcrumbs items={breadcrumbItems} />

      {/*
        A plain two-column grid, nothing fancier: the left column holds
        the image AND specs/description/bullets together as one block,
        so it's naturally much taller than the right column once there's
        any real spec content - that height difference is what gives the
        right column's sticky position real travel. No grid-row-span,
        no explicit row/col placement: those were a leftover from when
        specs still lived in the right column (making it as tall as the
        row itself, with nowhere to stick) - now that specs moved to the
        left column, the simplest possible two-column layout already
        produces the right behavior on its own, and anything more was
        just adding surface area for a cross-browser sticky+grid bug
        with no actual benefit.
      */}
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div>
          <div className="relative aspect-square overflow-hidden rounded-lg bg-button-secondary-bg">
            {variant.images.length > 0 && (
              <Image
                src={variant.images[activeImage]}
                alt={variant.title}
                fill
                preload
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="object-cover"
              />
            )}
          </div>
          {variant.images.length > 1 && (
            <div className="mt-4 flex gap-3">
              {variant.images.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  onClick={() => setActiveImage(index)}
                  aria-label={`Show image ${index + 1}`}
                  aria-current={index === activeImage}
                  className={`relative h-16 w-16 overflow-hidden rounded-md border-2 transition-colors ${
                    index === activeImage ? 'border-accent' : 'border-transparent'
                  }`}
                >
                  <Image src={image} alt="" fill sizes="64px" className="object-cover" />
                </button>
              ))}
            </div>
          )}

          {variant.specs.length > 0 && (
            <div className="mt-8 space-y-6">
              {variant.specs.map((group) => (
                <div key={group.group}>
                  <p className="text-xs font-bold uppercase tracking-wide text-primary">
                    {group.group}
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                    {group.specs.map((spec) => (
                      <div
                        key={spec.label}
                        className="flex justify-between gap-3 border-b border-border py-2 text-sm"
                      >
                        <span className="text-text-muted">{spec.label}</span>
                        <span className="text-right text-text-primary">{spec.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {variant.description && (
            <p className="mt-8 text-sm text-text-muted">{variant.description}</p>
          )}

          {variant.bullets.length > 0 && (
            <ul className="mt-4 space-y-2">
              {variant.bullets.map((bullet) => (
                <li key={bullet} className="flex gap-2 text-sm text-text-muted">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" />
                  {bullet}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div
          data-testid="product-buy-box"
          className="helper-sticky-under-breadcrumbs lg:self-start lg:pt-6"
        >
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-accent">
            {ancestors[0]?.name ?? node?.name ?? 'Product'}
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-text-primary md:text-3xl">
            {variant.title}
          </h1>
          {variant.sku && (
            <p className="mt-1 text-sm text-text-muted">SKU: {variant.sku}</p>
          )}

          <PriceTiers tiers={variant.priceTiers} />

          <div className="mt-6 flex flex-wrap items-end gap-4">
            <div>
              <label htmlFor="quantity" className="text-sm font-medium text-text-primary">
                Quantity
              </label>
              <QuantityInput
                id="quantity"
                value={orderQuantity}
                min={variant.minQuantity}
                onChange={setQuantity}
                className="mt-1 w-24 rounded-md border border-border px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

          </div>

          {variant.palletQuantity != null && (
            <p className="mt-2 text-xs text-text-muted">
              Order {variant.palletQuantity} or more and the full-pallet price applies automatically.
            </p>
          )}

          {variant.minQuantity > 1 && (
            <p className="mt-3 text-sm text-text-muted">
              Minimum order: {variant.minQuantity} units. Prices are per unit.
            </p>
          )}
          {variant.backOrder && (
            <p className="mt-3 text-sm text-text-muted">
              On back order — ships as soon as it is back in stock.
            </p>
          )}
          {!variant.available && (
            <p role="status" className="mt-3 text-sm font-semibold text-red-600">
              Currently not available.
            </p>
          )}

          <button
            ref={addToCartButtonRef}
            type="button"
            onClick={handleAddToCart}
            disabled={!variant.available}
            className="mt-6 inline-flex h-12 items-center rounded-full bg-accent px-6 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {variant.available ? 'Add to Cart' : 'Not Available'}
          </button>
        </div>
      </div>
    </main>

    {variant.available && (
      <StickyBuyBar
        targetRef={addToCartButtonRef}
        priceLabel={stickyPriceLabel}
        onAddToCart={handleAddToCart}
      />
    )}

    {node?.variants?.length > 0 && (
      <section className="mx-auto max-w-6xl px-6 py-10 pb-24 lg:pb-0">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-accent">Options</p>
        <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-text-primary">
          Available Options
        </h2>
        <div className="mt-6">
          <VariantsTable
            variants={node.variants}
            currentVariantId={numericId}
            productSlug={slugify(node.name) || String(node.id)}
            displayFields={node.displayFields}
          />
        </div>
      </section>
    )}
    </>
  );
}
