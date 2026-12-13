'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { resolveImageUrl } from '@/lib/cdn';
import { slugify } from '@/lib/slugify';
import { extractPurchaseRules } from '@/lib/variantFields';

function toCartLine(variant) {
  return {
    id: variant.id,
    title: variant.title,
    sku: variant.sku ?? null,
    price: variant.one_four_units ? Number(variant.one_four_units) : null,
    priceFiveNine: variant.five_nine_units ? Number(variant.five_nine_units) : null,
    priceTenPlus: variant.ten_plus_units ? Number(variant.ten_plus_units) : null,
    palletPrice: variant.pallet_pricing ? Number(variant.pallet_pricing) : null,
    unit: variant.unit ?? null,
    ...extractPurchaseRules(variant),
    image: resolveImageUrl(variant.variant_images?.[0]?.image?.url) ?? null,
    href: `/product/${slugify(variant.title)}/${variant.id}`,
  };
}

export function useVariantsByIds(ids) {
  const sortedIds = [...ids].sort((a, b) => a - b);

  return useQuery({
    queryKey: ['variants', sortedIds],
    queryFn: async () => {
      const { data } = await api.post('/variant/id-list', { ids: sortedIds });
      return data;
    },
    select: (data) => data.map(toCartLine),
    enabled: sortedIds.length > 0,
    staleTime: 5 * 60 * 1000,
  });
}
