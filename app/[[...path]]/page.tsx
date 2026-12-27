import { notFound } from 'next/navigation';
import { publicCatalog, storageAvailable } from '../server/database';
import Store from '../store';
import { products as sampleCatalog } from '../catalog';

type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Page({ params, searchParams }: Props) {
  const { path = [] } = await params;
  const search = await searchParams;
  const catalog = await publicCatalog().catch(() => null);
  const products = catalog ?? sampleCatalog;
  const route = path[0] ?? 'home';
  const product = route === 'p' ? products.find(item => item.id === path[1]) : undefined;
  if (route === 'p' ? !product || path.length !== 2 : path.length > 1 ||
    !['home', 'shop', 'compare', 'cart', 'checkout', 'confirmation', 'request', 'account', 'favorites', 'offers', 'track', 'guides', 'help'].includes(route)) notFound();

  const value = (name: string) => typeof search[name] === 'string' ? search[name] : '';
  return <Store checkoutAvailable={Boolean(catalog) && storageAvailable()} products={products} key={product?.id ?? route} route={route} product={product} query={value('q')} category={value('category')} brand={value('brand')}
    sorting={value('sort')} compatible={value('fit') === '1'} reference={value('ref')} />;
}
