import { CatalogNodeView } from '@/components/catalog/CatalogNodeView';
import { fetchApi } from '@/lib/seo';
import { findNodeBySlug } from '@/lib/catalogNodeTree';

export async function generateMetadata({ params }) {
  const { path } = await params;
  const tree = await fetchApi('/catalog-node');
  const node = tree ? findNodeBySlug(tree, path[path.length - 1]) : null;
  return { title: node?.name ?? 'Products' };
}

export default async function CatalogNodePage({ params }) {
  const { path } = await params;
  return <CatalogNodeView path={path} />;
}
