import { SITE_URL, fetchApi } from '@/lib/seo';
import { canonicalPath } from '@/lib/catalogNodeTree';
import { slugify } from '@/lib/slugify';

const STATIC_PATHS = [
  '',
  '/search',
  '/about-us',
  '/industries',
  '/product-guidance',
  '/faq',
  '/support',
  '/quote',
  '/track-order',
  '/shipping-policy',
  '/return-refund-policy',
  '/privacy-policy',
  '/terms-and-conditions',
];

function catalogUrls(tree, nodes = tree) {
  return nodes.flatMap((node) => [
    `/category/${canonicalPath(tree, node.id).join('/')}`,
    ...(node.variants ?? []).map((variant) => `/product/${slugify(node.name)}/${variant.id}`),
    ...catalogUrls(tree, node.children ?? []),
  ]);
}

export default async function sitemap() {
  const tree = (await fetchApi('/catalog-node')) ?? [];
  return [...STATIC_PATHS, ...catalogUrls(tree)].map((path) => ({ url: `${SITE_URL}${path}` }));
}
