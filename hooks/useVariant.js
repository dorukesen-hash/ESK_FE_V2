'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { resolveImageUrl } from '@/lib/cdn';
import {
  extractPriceTiers,
  extractBullets,
  extractGroupedSpecs,
  extractPurchaseRules,
} from '@/lib/variantFields';

function toVariantDetail(variant) {
  const images = (variant.variant_images ?? [])
    .map((entry) => resolveImageUrl(entry.image?.url))
    .filter(Boolean);

  return {
    id: variant.id,
    title: variant.title,
    sku: variant.sku ?? null,
    description: variant.description ?? null,
    unit: variant.unit ?? null,
    priceTiers: extractPriceTiers(variant),
    ...extractPurchaseRules(variant),
    bullets: extractBullets(variant),
    specs: extractGroupedSpecs(variant),
    images,
    nodeId: variant.nodeId ?? null,
    categoryId: variant.categoryId ?? null,
    subcategoryId: variant.subcategoryId ?? null,
    productId: variant.productId ?? null,
  };
}

// initialData: the raw variant the server already fetched for this page's HTML.
export function useVariant(variantId, initialData) {
  return useQuery({
    initialData,
    // Up to an hour old (server cache): show it at once, refresh stock and prices right away.
    initialDataUpdatedAt: 0,
    queryKey: ['variant', variantId],
    queryFn: async () => {
      const { data } = await api.get(`/variant/${variantId}`);
      return data;
    },
    select: toVariantDetail,
    enabled: variantId != null,
    staleTime: 5 * 60 * 1000,
  });
}
