import { cache } from 'react';
import { notFound } from 'next/navigation';
import { ProductView } from '@/components/catalog/ProductView';
import { SITE_URL, fetchApi } from '@/lib/seo';
import { resolveImageUrl } from '@/lib/cdn';
import { findNode } from '@/lib/catalogNodeTree';
import { slugify } from '@/lib/slugify';
import { extractPriceTiers, extractPurchaseRules } from '@/lib/variantFields';

// One API call per request, shared by the metadata and the page. Answers the
// raw variant, false when the API says it does not exist, null when the API
// could not be reached (the page then loads the product in the browser).
const getVariant = cache((variantId) =>
  /^\d+$/.test(variantId) ? fetchApi(`/variant/${variantId}`, false) : false
);

// The one address search engines should index: the sitemap's (app/sitemap.js).
async function canonicalPath(variant, productSlug) {
  const tree = (await fetchApi('/catalog-node')) ?? [];
  const node = findNode(tree, variant.nodeId);
  return `/product/${(node && slugify(node.name)) || productSlug}/${variant.id}`;
}

function imageUrls(variant) {
  return (variant.variant_images ?? [])
    .map((entry) => resolveImageUrl(entry.image?.url))
    .filter(Boolean);
}

export async function generateMetadata({ params }) {
  const { productSlug, variantId } = await params;
  const variant = await getVariant(variantId);
  if (!variant?.title) return { title: 'Product' };
  const [image] = imageUrls(variant);
  return {
    title: variant.sku ? `${variant.title} (${variant.sku})` : variant.title,
    description: variant.description?.slice(0, 160) || undefined,
    alternates: { canonical: await canonicalPath(variant, productSlug) },
    openGraph: image ? { images: [image] } : undefined,
  };
}

function ProductJsonLd({ variant, url }) {
  const [tier] = extractPriceTiers(variant);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: variant.title,
    sku: variant.sku ?? undefined,
    description: variant.description ?? undefined,
    image: imageUrls(variant),
    offers: tier && {
      '@type': 'Offer',
      url,
      price: tier.price.toFixed(2),
      priceCurrency: 'USD',
      availability: extractPurchaseRules(variant).available
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
  };
  return (
    <script
      type="application/ld+json"
      // "<" escaped so product text can never close the script tag.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

export default async function ProductVariantPage({ params }) {
  const { productSlug, variantId } = await params;
  const variant = await getVariant(variantId);
  if (variant === false) notFound();
  return (
    <>
      {variant && (
        <ProductJsonLd
          variant={variant}
          url={`${SITE_URL}${await canonicalPath(variant, productSlug)}`}
        />
      )}
      <ProductView variantId={variantId} initialData={variant ?? undefined} />
    </>
  );
}
