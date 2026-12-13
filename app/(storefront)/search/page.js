import { Suspense } from 'react';
import { SearchView } from '@/components/catalog/SearchView';

export const metadata = { title: 'All Products', description: 'Browse and search the full ESK Packaging catalog.' };

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchView />
    </Suspense>
  );
}
