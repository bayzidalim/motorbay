'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { categories, findProducts, fit, savingsFor, vehicles, zones, type Product, type Variant } from './catalog';
import Icon from './ui-icon';
import SiteFooter from './site-footer';

type Line = { id: string; variant: number; vehicle: string; quantity: number };
type Receipt = { ref: string; total: number; pickup: boolean; phoneSuffix?: string; placedAt?: string; token?: string; status?: string; tracking?: string };
type Review = { rating: number; text: string };
type State = { bn: boolean; vehicle: string; lines: Line[]; saved: string[]; comparing: string[]; receipts: Receipt[]; reviews: Record<string, Review> };
type Props = {
  checkoutAvailable: boolean; products: Product[]; route: string; product?: Product; query: string; category: string; brand: string;
  sorting: string; compatible: boolean; reference: string;
};

const empty: State = { bn: false, vehicle: '', lines: [], saved: [], comparing: [], receipts: [], reviews: {} };
const storageKey = 'motorbay-prototype-v1';
const changeEvent = 'motorbay-changed';
let cachedRaw: string | null = null;
let cachedState = empty;
const getServerState = () => empty;

function getState() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== cachedRaw) {
      cachedState = raw ? { ...empty, ...JSON.parse(raw) } : empty;
      cachedRaw = raw;
    }
  } catch {
    return empty;
  }
  return cachedState;
}

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener(changeEvent, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(changeEvent, listener);
  };
}

function updateState(update: (state: State) => State) {
  localStorage.setItem(storageKey, JSON.stringify(update(getState())));
  window.dispatchEvent(new Event(changeEvent));
}

const key = (line: Line) => JSON.stringify([line.id, line.variant, line.vehicle]);
const imagePath = (name: string) => '/images/' + name + '.webp';
const url = (values: Record<string, string>) => {
  const params = new URLSearchParams(Object.entries(values).filter(([, value]) => value));
  return '/shop' + (params.size ? '?' + params.toString() : '');
};

export default function Store(props: Props) {
  const { checkoutAvailable, products, route, product, query, category, sorting, compatible, reference } = props;
  const brands = [...new Set(products.map(item => item.brand))].sort();
  const deals = products.filter(item => item.variants.some(option => savingsFor(option) > 0));
  const brand = brands.includes(props.brand) ? props.brand : '';
  const router = useRouter();
  const state = useSyncExternalStore(subscribe, getState, getServerState);
  const { bn, vehicle, lines, saved, comparing, receipts, reviews } = state;
  const t = (en: string, bangla: string) => bn ? bangla : en;
  const money = (amount: number) => '৳' + amount.toLocaleString(bn ? 'bn-BD' : 'en-BD');
  const vehicleName = vehicles.find(item => item.id === vehicle)?.label;
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const [searchTerm, setSearchTerm] = useState(query);
  const [arrivalCount, setArrivalCount] = useState(4);
  const [tracking, setTracking] = useState<Receipt | null | undefined>(undefined);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const supportPhone = process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? '';
  const [garage, setGarage] = useState(false);
  const [notice, setNotice] = useState('');
  const [removed, setRemoved] = useState<Line | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterCategory, setFilterCategory] = useState(category);
  const [filterBrand, setFilterBrand] = useState(brand);
  const [preview, setPreview] = useState<Product | null>(null);
  const [previewVariant, setPreviewVariant] = useState(0);
  const [filterFit, setFilterFit] = useState(compatible);
  const [variant, setVariant] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [zoom, setZoom] = useState(false);
  const [zoneId, setZoneId] = useState('dhaka');
  const [pickup, setPickup] = useState(false);
  const [review, setReview] = useState<{ name: string; phone: string; email: string; address: string } | null>(null);
  const attempt = useRef('');
  const submitting = useRef(false);
  const [orderError, setOrderError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    document.documentElement.lang = bn ? 'bn' : 'en';
  }, [bn]);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  const cart = lines.flatMap(line => {
    const item = products.find(entry => entry.id === line.id);
    const option = item?.variants[line.variant];
    return item && option ? [{ line, item, option }] : [];
  });
  const subtotal = cart.reduce((sum, { line, option }) => sum + line.quantity * option.price, 0);
  const savings = cart.reduce((sum, { line, option }) => sum + line.quantity * savingsFor(option), 0);
  const shipping = zones.find(zone => zone.id === zoneId)?.fee ?? 0;
  const total = subtotal + (pickup ? 0 : shipping);
  const receipt = receipts.find(order => order.ref === reference);
  const sticky = ['p', 'cart', 'checkout'].includes(route);
  const filters = { q: query, category, brand, sort: sorting, fit: compatible ? '1' : '' };
  const shownProducts = (selected: string, selectedBrand: string, onlyFit: boolean) =>
    findProducts(query, selected, products).filter(item =>
      (!selectedBrand || item.brand === selectedBrand) && (!onlyFit || fit(item, vehicle) === 'match'));
  const results = shownProducts(category, brand, compatible);
  const compareProducts = comparing.flatMap(id => products.filter(item => item.id === id));
  const compareLabel = t('Compare', 'তুলনা করুন') + ' (' + comparing.length + ')';
  const previewOption = preview?.variants[previewVariant];
  if (sorting === 'price-up') results.sort((a, b) => (a.variants[0]?.price ?? Infinity) - (b.variants[0]?.price ?? Infinity));

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    router.push(url({ ...(route === 'shop' ? filters : {}), q: String(data.get('q') ?? '').trim() }));
  }

  function toggleSaved(id: string) {
    updateState(previous => ({
      ...previous,
      saved: previous.saved.includes(id) ? previous.saved.filter(item => item !== id) : [...previous.saved, id],
    }));
  }

  function toggleCompare(id: string) {
    const selectedIds = getState().comparing;
    if (!selectedIds.includes(id) && selectedIds.length >= 3) {
      setNotice(t('Remove a product before comparing another.', 'আরেকটি পণ্য তুলনা করতে আগে একটি পণ্য সরান।'));
      return;
    }
    updateState(current => ({
      ...current,
      comparing: current.comparing.includes(id)
        ? current.comparing.filter(item => item !== id)
        : [...current.comparing, id],
    }));
  }

  function choosePreview(item: Product) {
    setNotice('');
    setPreviewVariant(0);
    setPreview(item);
  }

  function add(item: Product, choice: number, units: number, buyNow = false) {
    const option = item.variants[choice];
    if (!option || fit(item, vehicle) === 'excluded') return false;
    const next: Line = { id: item.id, variant: choice, vehicle, quantity: units };
    const previous = getState();
    const others = previous.lines.filter(line => line.id === item.id && line.variant === choice && key(line) !== key(next));
    const existing = previous.lines.find(line => key(line) === key(next));
    const available = option.stock - others.reduce((sum, line) => sum + line.quantity, 0);
    if (units + (existing?.quantity ?? 0) > available) {
      setNotice(t('That quantity exceeds available stock.', 'পর্যাপ্ত স্টক নেই।'));
      return false;
    }
    updateState(current => ({
      ...current,
      lines: existing
        ? current.lines.map(line => key(line) === key(next) ? { ...line, quantity: line.quantity + units } : line)
        : [...current.lines, next],
    }));
    if (buyNow && checkoutAvailable) router.push('/checkout');
    else setNotice(t('Added to your cart.', 'কার্টে যোগ করা হয়েছে।'));
    return true;
  }

  function updateQuantity(target: Line, units: number) {
    updateState(current => ({
      ...current, lines: current.lines.map(line => key(line) === key(target) ? { ...line, quantity: units } : line),
    }));
    setReview(null);
  }

  function remove(target: Line) {
    setRemoved(target);
    updateState(current => ({ ...current, lines: current.lines.filter(line => key(line) !== key(target)) }));
  }

  function undo() {
    if (!removed) return;
    const option = products.find(item => item.id === removed.id)?.variants[removed.variant];
    const allocated = getState().lines.filter(line => line.id === removed.id && line.variant === removed.variant);
    if (!option || allocated.reduce((sum, line) => sum + line.quantity, 0) + removed.quantity > option.stock) {
      setNotice(t('There is insufficient stock to restore this item.', 'পণ্যটি ফেরত যোগ করার মতো স্টক নেই।'));
      setRemoved(null);
      return;
    }
    updateState(current => ({
      ...current,
      lines: current.lines.some(line => key(line) === key(removed))
        ? current.lines.map(line => key(line) === key(removed) ? { ...line, quantity: line.quantity + removed.quantity } : line)
        : [...current.lines, removed],
    }));
    setRemoved(null);
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checkoutAvailable || !online || !cart.length || submitting.current || !getState().lines.length) return;
    setOrderError('');
    if (!review) {
      const data = new FormData(event.currentTarget);
      attempt.current = crypto.randomUUID();
      setReview({ name: String(data.get('name')), phone: String(data.get('phone')), email: String(data.get('email') ?? '').trim(), address: String(data.get('address') ?? '') });
      return;
    }
    submitting.current = true;
    setSubmitted(true);
    try {
      const response = await fetch('/api/v1/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attempt: attempt.current, lines, pickup, zone: zoneId, ...review, expected: Math.round(total * 100) }),
      });
      const result = await response.json();
      if (!response.ok) {
        setOrderError(response.status === 422
          ? t('Check your details and refresh the cart if availability or prices changed.', 'তথ্য যাচাই করুন। দাম বা স্টক বদলালে কার্ট রিফ্রেশ করুন।')
          : t('Unable to submit. Try again.', 'অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।'));
        return;
      }
      const order: Receipt = { ...result, phoneSuffix: review.phone.replace(/\D/g, '').slice(-4) };
      updateState(current => ({ ...current, receipts: [order, ...current.receipts.filter(item => item.ref !== order.ref)], lines: [] }));
      router.replace('/confirmation?ref=' + order.ref);
    } catch {
      setOrderError(t('Unable to confirm submission. Try again.', 'অর্ডার নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।'));
    } finally {
      submitting.current = false;
      setSubmitted(false);
    }
  }

  function price(option: Variant) {
    return <span className="variant-price"><strong>{money(option.price)}</strong>
      {savingsFor(option) > 0 && <del aria-label={t('Original price', 'আগের দাম')}>{money(option.originalPrice!)}</del>}
    </span>;
  }

  async function trackOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const ref = String(data.get('reference')).trim().toUpperCase();
    const phone = String(data.get('phone')).replace(/\D/g, '');
    const order = receipts.find(item => item.ref === ref && item.phoneSuffix && item.phoneSuffix === phone);
    if (!order?.token) {
      setTracking(order ?? null);
      return;
    }
    try {
      const response = await fetch('/api/v1/orders?ref=' + encodeURIComponent(ref), {
        headers: { Authorization: 'Bearer ' + order.token },
      });
      setTracking(response.ok ? await response.json() : null);
    } catch {
      setTracking(null);
    }
  }

  function saveReview(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = String(data.get('review')).trim();
    const rating = Number(data.get('rating'));
    if (!text || !Number.isInteger(rating) || rating < 1 || rating > 5) return;
    updateState(current => ({ ...current, reviews: { ...current.reviews, [id]: { rating, text } } }));
    setShowReviewForm(false);
  }

  function fitLabel(item: Product) {
    const status = fit(item, vehicle);
    return <span className={'fit ' + status}>
      {status === 'match' ? <><Icon name="check" size={14}/>{t('Verified fit', 'ফিট নিশ্চিত')}</> :
        status === 'excluded' ? <><Icon name="close" size={14}/>{t('Does not fit', 'ফিট হবে না')}</> :
        t('Fit unconfirmed', 'ফিট অনিশ্চিত')}
    </span>;
  }

  function card(item: Product) {
    const option = item.variants[0];
    return <article className="product-card" key={item.id}>
      <div className="product-media">
        <Link href={'/p/' + item.id} aria-label={t(item.name, item.bn)}>
          <Image src={imagePath(item.image)} alt="" fill sizes="(max-width: 600px) 48vw, 280px" />
        </Link>
        <button className={'icon save ' + (saved.includes(item.id) ? 'selected' : '')}
          aria-label={t('Save ', 'সংরক্ষণ করুন ') + t(item.name, item.bn)} aria-pressed={saved.includes(item.id)}
          onClick={() => toggleSaved(item.id)}><Icon name="heart" size={19}/></button>
        <button className={'icon compare-toggle ' + (comparing.includes(item.id) ? 'selected' : '')}
          aria-label={t('Compare ', 'তুলনা করুন ') + t(item.name, item.bn)} aria-pressed={comparing.includes(item.id)}
          onClick={() => toggleCompare(item.id)}><Icon name="compare" size={19}/></button>
      </div>
      <div className="product-info">
        <div className="product-meta"><span>{item.brand} · {item.code}</span>{item.rating && <span className="rating">★ {item.rating}</span>}</div>
        <Link className="product-name" href={'/p/' + item.id}>{t(item.name, item.bn)}</Link>
        {option && <div className="muted small">{t(option.label, option.bn)} · {option.stock ? t('In stock', 'স্টকে আছে') : t('Out of stock', 'স্টক নেই')}</div>}
        <div className="product-end">{option ? price(option) : <strong>{t('Inquiry only', 'শুধু অনুসন্ধান')}</strong>}
          <button className="icon quick" onClick={() => choosePreview(item)} aria-label={t('Quick view: ', 'দ্রুত দেখুন: ') + t(item.name, item.bn)}><Icon name="plus" size={20}/></button>
        </div>
        {option && fitLabel(item)}
      </div>
    </article>;
  }

  const sectionHeading = (title: string, target: string, action: string) =>
    <div className="section-head"><h2>{title}</h2><Link className="inline-link" href={target}>{action}<Icon name="arrow" size={16}/></Link></div>;

  const navigation = [
    { href: '/', icon: 'home', text: t('Home', 'হোম'), route: 'home' },
    { href: '/shop', icon: 'shop', text: t('Shop', 'কেনাকাটা'), route: 'shop' },
    { href: '/request', icon: 'plus', text: t('Request', 'অনুরোধ'), route: 'request' },
    { href: '/cart', icon: 'cart', text: t('Cart', 'কার্ট'), route: 'cart' },
    { href: '/account', icon: 'user', text: t('Account', 'অ্যাকাউন্ট'), route: 'account' },
  ];

  const summary = (estimate: boolean) => <aside className="panel summary">
    <h2>{t('Order summary', 'অর্ডারের সারাংশ')}</h2>
    <dl>
      <div><dt>{t('Subtotal', 'উপমোট')}</dt><dd>{money(subtotal)}</dd></div>
      <div><dt>{t('Delivery', 'ডেলিভারি')}</dt><dd>{estimate ? t('Calculated at checkout', 'চেকআউটে হিসাব হবে') : money(pickup ? 0 : shipping)}</dd></div>
      <div><dt>{t('Savings', 'সাশ্রয়')}</dt><dd>{money(savings)}</dd></div>
      <div><dt>{t('Tax & fees', 'কর ও ফি')}</dt><dd>{money(0)}</dd></div>
      <div className="total"><dt>{estimate ? t('Estimated total', 'আনুমানিক মোট') : t('Total', 'মোট')}</dt><dd>{money(estimate ? subtotal : total)}</dd></div>
    </dl>
    {estimate && <Link className="button primary full" href="/checkout">{t('Checkout', 'চেকআউট')} <Icon name="arrow" size={18}/></Link>}
  </aside>;

  const selected = product?.variants[variant];
  const stock = selected?.stock ?? 0;
  return <>
    <a className="skip" href="#main">{t('Skip to content', 'মূল বিষয়বস্তুতে যান')}</a>
    <div className="topline"><div className="shell"><span><Icon name="pin" size={14}/> {t('Delivering across Bangladesh', 'সারা বাংলাদেশে ডেলিভারি')}</span><button onClick={() => updateState(current => ({ ...current, bn: !current.bn }))} aria-label={t('Switch to Bangla', 'ইংরেজিতে বদলান')}>{bn ? 'English' : 'বাংলা'}</button></div></div>
    <header className="site-header">
      <div className="shell header-layout">
        <Link href="/" className="logo" aria-label="Motorbay"><span className="logo-mark"><Icon name="bolt" size={21}/></span><span>motor<span>bay</span><small>AUTO &amp; MOTO PARTS</small></span></Link>
        <form className="search" onSubmit={search} role="search"><Icon name="search"/><input key={query} name="q" defaultValue={query} list="product-suggestions" autoComplete="off" onChange={event => setSearchTerm(event.target.value)} aria-label={t('Search products', 'পণ্য খুঁজুন')} placeholder={t('Search by part name or part number', 'নাম বা পার্ট নম্বর দিয়ে খুঁজুন')}/><datalist id="product-suggestions">{searchTerm.trim() && findProducts(searchTerm, '', products).slice(0, 6).map(item => <option key={item.id} value={t(item.name, item.bn)} label={item.code}/>)}</datalist><button className="search-submit" aria-label={t('Search', 'খুঁজুন')}><Icon name="arrow" size={18}/></button></form>
        <div className="header-actions"><button onClick={() => setGarage(true)}><Icon name="car"/><span>{t('My Garage', 'আমার গ্যারেজ')}</span></button><Link href="/account" aria-label={t('Account', 'অ্যাকাউন্ট')}><Icon name="user"/></Link><Link className="cart-icon" href="/cart" aria-label={t('Cart', 'কার্ট') + ' ' + count}><Icon name="cart"/><b key={count} className={count ? 'cart-badge-active' : undefined}>{count}</b></Link></div>
      </div>
      <div className="desktop-nav"><div className="shell"><Link className={route === 'home' ? 'active' : ''} href="/">{t('Home', 'হোম')}</Link><Link className={route === 'shop' && !category ? 'active' : ''} href="/shop">{t('Shop all', 'সব পণ্য')}</Link>
        {categories.map(item => <Link className={category === item.id ? 'active' : ''} href={url({ category: item.id })} key={item.id}>{t(item.en, item.bn)}</Link>)}
        <Link className={route === 'offers' ? 'active' : ''} href="/offers">{t('Offers', 'অফার')}</Link>
        <Link className="request-nav" href="/request"><Icon name="plus" size={17}/>{t('Request a part', 'পার্টের অনুরোধ')}</Link>
      </div></div>
    </header>
    {!online && <div className="offline" role="status">{t('You’re offline. Reconnect before placing an order.', 'আপনি অফলাইনে আছেন। অর্ডারের আগে সংযোগ চালু করুন।')}</div>}
    {notice && !preview && <div className="toast" role="status">{notice}<button className="icon" onClick={() => setNotice('')} aria-label={t('Dismiss', 'বন্ধ করুন')}><Icon name="close" size={17}/></button></div>}
    <main id="main" className={'shell main ' + (sticky ? 'with-sticky' : '')}>
      {route === 'home' && <>
        <section className="hero">
          <Image src={imagePath('hero')} alt="" fill priority sizes="(max-width: 1240px) 100vw, 1200px" />
          <div className="hero-content"><h1>{t('The right parts.', 'সঠিক যন্ত্রাংশ।')}<br/><em>{t('For every ride.', 'প্রতিটি যাত্রায়।')}</em></h1><p>{t('Find parts, fluids and essentials for your car or motorcycle.', 'গাড়ি ও মোটরসাইকেলের যন্ত্রাংশ, তেল ও প্রয়োজনীয় পণ্য খুঁজুন।')}</p><Link href="/shop" className="button primary">{t('Shop parts', 'পণ্য দেখুন')}<Icon name="arrow" size={18}/></Link></div>
        </section>
        <section className="garage-bar">
          <span className="garage-icon"><Icon name="car" size={26}/></span>
          <div><strong>{vehicleName || t('Find parts that fit your vehicle', 'আপনার বাহনের উপযুক্ত যন্ত্রাংশ খুঁজুন')}</strong><p>{vehicle ? t('Your selected vehicle', 'আপনার নির্বাচিত বাহন') : t('Add your vehicle to check compatibility as you shop.', 'সামঞ্জস্য যাচাই করতে আপনার বাহন যোগ করুন।')}</p></div>
          <button className="button outline" onClick={() => setGarage(true)}><Icon name={vehicle ? 'car' : 'plus'} size={18}/>{vehicle ? t('Change', 'পরিবর্তন') : t('Add vehicle', 'বাহন যোগ করুন')}</button>
        </section>
        <section className="store-section">{sectionHeading(t('Shop by category', 'বিভাগ অনুযায়ী কেনাকাটা'), '/shop', t('View all', 'সব দেখুন'))}
          <div className="category-grid">{categories.map(item => <Link className="category" href={url({ category: item.id })} key={item.id}>
            <Image src={imagePath(item.image)} alt="" fill sizes="(max-width: 650px) 31vw, 380px" />
            <div><h3>{t(item.en, item.bn)}</h3><p>{t(item.detail, item.detailBn)}</p><span><Icon name="arrow" size={17}/></span></div>
          </Link>)}</div>
        </section>
        <section className="store-section">{sectionHeading(t('Popular parts', 'জনপ্রিয় যন্ত্রাংশ'), '/shop', t('Shop all', 'সব পণ্য'))}<div className="product-grid">{products.slice(0, 4).map(card)}</div></section>
        {vehicle && <section className="store-section">{sectionHeading(t('Fits your vehicle', 'আপনার বাহনের জন্য উপযুক্ত'), url({ fit: '1' }), t('View all', 'সব দেখুন'))}<div className="product-grid">{products.filter(item => fit(item, vehicle) === 'match').map(card)}</div></section>}
        <section className="store-section" aria-labelledby="featured-brands">
          <div className="section-head"><h2 id="featured-brands">{t('Featured Brands', 'নির্বাচিত ব্র্যান্ড')}</h2>
            <Link className="inline-link" href="/shop">{t('Shop all', 'সব পণ্য')}<Icon name="arrow" size={16}/></Link>
          </div>
          <ul className="featured-brands">
            {brands.map(name => <li key={name}>
              <Link href={url({ brand: name })}><strong>{name}</strong><Icon name="arrow" size={18}/></Link>
            </li>)}
          </ul>
        </section>
        <section className="store-section">{sectionHeading(t('Current offers', 'বর্তমান অফার'), '/offers', t('View offers', 'অফার দেখুন'))}<div className="product-grid">{deals.map(card)}</div></section>
        <section className="store-section"><h2>{t('New arrivals', 'নতুন পণ্য')}</h2>
          <div className="product-grid">{products.filter(item => !item.restricted).slice().reverse().slice(0, arrivalCount).map(card)}</div>
          {arrivalCount < products.filter(item => !item.restricted).length && <button className="button outline load-more" onClick={() => setArrivalCount(current => current + 4)}>{t('Load more', 'আরও দেখুন')}</button>}
        </section>
        <section className="request-strip"><div><h2>{t('Looking for a specific part?', 'নির্দিষ্ট যন্ত্রাংশ খুঁজছেন?')}</h2><p>{t('Tell us the part number or your vehicle details.', 'পার্ট নম্বর বা আপনার বাহনের বিবরণ জানান।')}</p></div><Link className="button outline" href="/request">{t('Request a part', 'পার্টের অনুরোধ')}<Icon name="arrow" size={17}/></Link></section>
      </>}
      {route === 'shop' && <>
        <div className="page-heading"><h1>{t('Shop parts', 'পণ্য দেখুন')}</h1><button className="button outline" onClick={() => setGarage(true)}><Icon name="car"/>{vehicleName || t('Add vehicle', 'বাহন যোগ করুন')}</button></div>
        <div className="browse">
          <aside className="panel browse-sidebar"><h2>{t('Categories', 'বিভাগ')}</h2>
            <Link href={url({ ...filters, category: '' })} className={!category ? 'active' : ''}>{t('All parts', 'সব পণ্য')}</Link>
            {categories.map(item => <Link className={category === item.id ? 'active' : ''} key={item.id} href={url({ ...filters, category: item.id })}>{t(item.en, item.bn)}</Link>)}
            {vehicle && <Link className={compatible ? 'active' : ''} href={url({ ...filters, fit: compatible ? '' : '1' })}>{t('Verified fit only', 'শুধু নিশ্চিত ফিট')}</Link>}
            <label className="brand-filter">{t('Brand', 'ব্র্যান্ড')}
              <select aria-label={t('Brand', 'ব্র্যান্ড')} value={brand} onChange={event => router.push(url({ ...filters, brand: event.target.value }))}>
                <option value="">{t('All brands', 'সব ব্র্যান্ড')}</option>
                {brands.map(name => <option key={name}>{name}</option>)}
              </select>
            </label>
          </aside>
          <div>
            <div className="browse-tools"><strong>{t(results.length + ' results', results.length.toLocaleString('bn-BD') + 'টি ফলাফল')}</strong>
              <button className="button outline mobile-filter" onClick={() => { setFilterCategory(category); setFilterBrand(brand); setFilterFit(compatible); setFilterOpen(true); }}><Icon name="filter" size={18}/>{t('Filters', 'ফিল্টার')}</button>
              <select aria-label={t('Sort products', 'পণ্য সাজান')} value={sorting} onChange={event => router.push(url({ ...filters, sort: event.target.value }))}>
                <option value="">{t('Recommended', 'প্রস্তাবিত')}</option><option value="price-up">{t('Price: low to high', 'দাম: কম থেকে বেশি')}</option>
              </select>
            </div>
            {(query || category || brand || compatible) && <div className="chips">
              {query && <Link href={url({ ...filters, q: '' })}>{query} <Icon name="close" size={14}/></Link>}
              {categories.filter(item => item.id === category).map(item => <Link key={item.id} href={url({ ...filters, category: '' })}>{t(item.en, item.bn)} <Icon name="close" size={14}/></Link>)}
              {brand && <Link href={url({ ...filters, brand: '' })}>{brand} <Icon name="close" size={14}/></Link>}
              {compatible && <Link href={url({ ...filters, fit: '' })}>{t('Verified fit', 'ফিট নিশ্চিত')} <Icon name="close" size={14}/></Link>}
            </div>}
            {results.length ? <div className="product-grid">{results.map(card)}</div> : <div className="panel empty"><h2>{t('No matching parts', 'কোনো পণ্য পাওয়া যায়নি')}</h2><p>{t('Try another search or request the part you need.', 'অন্যভাবে খুঁজুন বা পার্টের অনুরোধ করুন।')}</p><Link className="button primary" href="/request">{t('Request a part', 'পার্টের অনুরোধ')}</Link></div>}
          </div>
        </div>
      </>}
      {route === 'offers' && <>
        <div className="page-heading"><h1>{t('Current offers', 'বর্তমান অফার')}</h1><Link className="inline-link" href="/shop">{t('Shop all', 'সব পণ্য')}<Icon name="arrow" size={17}/></Link></div>
        <div className="product-grid">{deals.map(card)}</div>
      </>}
      {route === 'favorites' && <>
        <div className="page-heading"><h1>{t('Favorites', 'প্রিয় পণ্য')}</h1><Link className="inline-link" href="/shop">{t('Browse parts', 'পণ্য দেখুন')}<Icon name="arrow" size={17}/></Link></div>
        {saved.length ? <div className="product-grid">{products.filter(item => saved.includes(item.id)).map(card)}</div> : <div className="panel empty"><p>{t('Save a product with the heart button to find it here.', 'হার্ট বোতাম দিয়ে সংরক্ষিত পণ্য এখানে পাবেন।')}</p></div>}
      </>}
      {route === 'track' && <div className="narrow">
        <div className="page-heading"><h1>{t('Track order', 'অর্ডার ট্র্যাক করুন')}</h1></div>
        <form className="panel fields" onSubmit={trackOrder}>
          <p className="muted">{t('Find a demo order placed in this browser.', 'এই ব্রাউজারে করা নমুনা অর্ডার খুঁজুন।')}</p>
          <label>{t('Order reference', 'অর্ডার নম্বর')}<input name="reference" required maxLength={24} defaultValue={reference} autoComplete="off"/></label>
          <label>{t('Last four digits of checkout phone', 'চেকআউট ফোনের শেষ চার সংখ্যা')}<input name="phone" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off"/></label>
          <button className="button primary">{t('Look up order', 'অর্ডার খুঁজুন')}</button>
          {tracking === null && <p className="feedback" role="status">{t('No matching demo order. Check the reference and phone digits. Older orders are listed under Account.', 'নমুনা অর্ডার মেলেনি। নম্বর ও ফোনের সংখ্যা যাচাই করুন। পুরোনো অর্ডার অ্যাকাউন্টে পাবেন।')}</p>}
        </form>
        {tracking && <section className="panel fields tracking-result" aria-live="polite">
          <h2>{t('Order received', 'অর্ডার গ্রহণ করা হয়েছে')}</h2>
          {tracking.status && <p>{t('Status', 'অবস্থা')} · {tracking.status}</p>}
          {tracking.tracking && <p>{t('Shipment reference', 'চালান নম্বর')} · {tracking.tracking}</p>}
          <p><strong>{tracking.ref}</strong>{tracking.placedAt && ' · ' + new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-BD', {dateStyle: 'medium', timeZone: 'Asia/Dhaka'}).format(new Date(tracking.placedAt))}</p>
          <p>{tracking.pickup ? t('Pickup', 'দোকান থেকে সংগ্রহ') : t('Home delivery', 'হোম ডেলিভারি')} · {t('Payment due', 'পরিশোধ বাকি')} {money(tracking.total)}</p>
          <Link className="inline-link" href={'/confirmation?ref=' + tracking.ref}>{t('View order details', 'অর্ডারের বিবরণ দেখুন')}<Icon name="arrow" size={17}/></Link>
        </section>}
      </div>}
      {route === 'compare' && <>
        <div className="page-heading"><h1>{t('Compare products', 'পণ্য তুলনা করুন')}</h1><Link className="inline-link" href="/shop">{t('Browse parts', 'পণ্য দেখুন')}<Icon name="arrow" size={17}/></Link></div>
        {compareProducts.length ? <div className="panel comparison" role="region" tabIndex={0} aria-label={t('Product comparison table', 'পণ্য তুলনার সারণি')}>
          <table>
            <thead><tr><th scope="col">{t('Product', 'পণ্য')}</th>{compareProducts.map(item => <th scope="col" key={item.id}>
              <Link className="product-name" href={'/p/' + item.id}>{t(item.name, item.bn)}</Link><button className="text-button" onClick={() => toggleCompare(item.id)} aria-label={t('Remove ', 'সরান ') + t(item.name, item.bn)}>{t('Remove', 'সরান')}</button>
            </th>)}</tr></thead>
            <tbody>{[
              { label: t('Brand', 'ব্র্যান্ড'), render: (item: Product) => item.brand },
              { label: t('Part number', 'পার্ট নম্বর'), render: (item: Product) => item.code },
              { label: t('Variants, price & stock', 'ভ্যারিয়েন্ট, দাম ও স্টক'), render: (item: Product) => item.variants.length ? <ul>{item.variants.map(option => <li key={option.label}>{t(option.label, option.bn)} · {money(option.price)}<br/><span className="muted">{option.stock ? t(option.stock + ' in stock', option.stock.toLocaleString('bn-BD') + 'টি স্টকে আছে') : t('Out of stock', 'স্টক নেই')}</span></li>)}</ul> : t('Inquiry only', 'শুধু অনুসন্ধান') },
              { label: vehicleName || t('Vehicle fit', 'বাহনের ফিট'), render: fitLabel },
            ].map(row => <tr key={row.label}><th scope="row">{row.label}</th>{compareProducts.map(item => <td key={item.id}>{row.render(item)}</td>)}</tr>)}</tbody>
          </table>
        </div> : <div className="panel empty"><h2>{t('No products selected', 'কোনো পণ্য বাছাই করা হয়নি')}</h2><p>{t('Use the compare button on a product card to add up to three products.', 'তুলনা বোতাম দিয়ে সর্বোচ্চ তিনটি পণ্য যোগ করুন।')}</p><Link className="button primary" href="/shop">{t('Browse parts', 'পণ্য দেখুন')}</Link></div>}
      </>}
      {route === 'p' && product && <>
        <Link className="back inline-link" href={url({ category: product.category })}><Icon name="back" size={18}/>{t('Back to parts', 'পণ্যে ফিরে যান')}</Link>
        <div className="detail">
          <div>
            <button className="detail-image" onClick={() => setZoom(true)} aria-label={t('Zoom product image', 'পণ্যের ছবি বড় করুন')}>
              <Image src={imagePath(product.image)} alt={t(product.name, product.bn)} fill priority sizes="(max-width: 800px) 100vw, 580px"/>
            </button>
            <button className="thumbnail" onClick={() => setZoom(true)} aria-label={t('Open product photo', 'পণ্যের ছবি খুলুন')}><Image src={imagePath(product.image)} alt="" width={64} height={64}/></button>
          </div>
          <article className="detail-info">
            <div className="product-meta"><span>{product.brand} · {product.code}</span><button className={'icon save-inline ' + (saved.includes(product.id) ? 'selected' : '')} aria-label={t('Save product', 'পণ্য সংরক্ষণ')} aria-pressed={saved.includes(product.id)} onClick={() => toggleSaved(product.id)}><Icon name="heart"/></button></div>
            <h1>{t(product.name, product.bn)}</h1>
            {product.rating && <p className="rating">★ {product.rating}</p>}
            {selected && <div className="detail-price">{price(selected)}</div>}
            {product.restricted ? <div className="panel"><h2>{t('Inquiry only', 'শুধু অনুসন্ধান')}</h2><p>{t('This fuel is available for inquiries only.', 'এই জ্বালানি সম্পর্কে শুধু অনুসন্ধান করা যাবে।')}</p><Link className="button primary" href="/request">{t('Make an inquiry', 'অনুসন্ধান করুন')}</Link></div> : <>
              {product.variants.length > 1 && <fieldset className="variants"><legend>{t('Select an option', 'একটি অপশন বাছুন')}</legend>{product.variants.map((option, index) =>
                <label className={variant === index ? 'chosen' : ''} key={option.label}><input type="radio" name="variant" checked={variant === index} onChange={() => { setVariant(index); setQuantity(1); }}/>{t(option.label, option.bn)}</label>)}</fieldset>}
              <div className="fit-panel"><Icon name="car"/><div><strong>{vehicleName || t('Check vehicle compatibility', 'বাহনের সামঞ্জস্য যাচাই করুন')}</strong><div>{fitLabel(product)}</div></div><button className="button outline" onClick={() => setGarage(true)}>{vehicle ? t('Change', 'পরিবর্তন') : t('Add vehicle', 'বাহন যোগ করুন')}</button></div>
              <p className="muted"><Icon name="truck" size={18}/> {stock ? t('In stock · Sample delivery in 1–4 business days', 'স্টকে আছে · নমুনা ডেলিভারি ১–৪ কর্মদিবস') : t('Out of stock', 'স্টক নেই')}</p>
              <div className="purchase">
                <div className="stepper" aria-label={t('Quantity', 'পরিমাণ')}><button className="icon" aria-label={t('Decrease quantity', 'পরিমাণ কমান')} disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}><Icon name="minus" size={18}/></button><span>{quantity}</span><button className="icon" aria-label={t('Increase quantity', 'পরিমাণ বাড়ান')} disabled={quantity >= stock} onClick={() => setQuantity(quantity + 1)}><Icon name="plus" size={18}/></button></div>
                <button className="button primary" disabled={!stock || fit(product, vehicle) === 'excluded'} onClick={() => add(product, variant, quantity)}>{t('Add to cart', 'কার্টে যোগ করুন')}</button>
                <button className="button outline" disabled={!checkoutAvailable || !stock || fit(product, vehicle) === 'excluded'} onClick={() => add(product, variant, quantity, true)}>{t('Buy now', 'এখনই কিনুন')}</button>
              </div>
            </>}
            <details open><summary>{t('Specifications', 'স্পেসিফিকেশন')}</summary><p>{product.brand} · {product.code} {selected && '· ' + t(selected.label, selected.bn)}</p></details>
            <details><summary>{t('Overview', 'বিবরণ')}</summary><p>{t(product.name, product.bn)} · {t('Sample catalog item', 'নমুনা ক্যাটালগ পণ্য')}</p></details>
            <details><summary>{t('Warranty & returns', 'ওয়ারেন্টি ও রিটার্ন')}</summary><p>{t('Terms will be confirmed for the launch catalog.', 'চূড়ান্ত ক্যাটালগে শর্তাবলি নিশ্চিত করা হবে।')}</p></details>
          </article>
        </div>
        {!product.restricted && <section className="panel store-section fields">
          <h2>{t('Product reviews', 'পণ্যের পর্যালোচনা')}</h2>
          {product.rating && <p>{t('Sample rating', 'নমুনা রেটিং')} · {product.rating}/5</p>}
          {reviews[product.id] && <div><strong>{t('Your review', 'আপনার পর্যালোচনা')} · {reviews[product.id].rating}/5</strong><p>{reviews[product.id].text}</p></div>}
          {!showReviewForm ? <button className="button outline" onClick={() => setShowReviewForm(true)}>{reviews[product.id] ? t('Edit review', 'পর্যালোচনা সম্পাদনা করুন') : t('Write a review', 'পর্যালোচনা লিখুন')}</button> :
            <form className="fields" onSubmit={event => saveReview(event, product.id)}>
              <label>{t('Rating', 'রেটিং')}<select name="rating" defaultValue={reviews[product.id]?.rating ?? 5}>{[5, 4, 3, 2, 1].map(stars => <option key={stars}>{stars}</option>)}</select></label>
              <label>{t('Review', 'পর্যালোচনা')}<textarea name="review" required rows={3} maxLength={500} defaultValue={reviews[product.id]?.text}/></label>
              <p className="muted">{t('Your demo review is saved in this browser.', 'আপনার নমুনা পর্যালোচনা এই ব্রাউজারে সংরক্ষিত হবে।')}</p>
              <div className="brand-links"><button className="button primary">{t('Save review', 'পর্যালোচনা সংরক্ষণ করুন')}</button><button type="button" className="button outline" onClick={() => setShowReviewForm(false)}>{t('Cancel', 'বাতিল')}</button></div>
            </form>}
        </section>}
        <section className="store-section">{sectionHeading(t('Related parts', 'সম্পর্কিত পণ্য'), url({ category: product.category }), t('View all', 'সব দেখুন'))}<div className="product-grid">{products.filter(item => item.category === product.category && item.id !== product.id).slice(0, 4).map(card)}</div></section>
      </>}
      {route === 'cart' && <>
        <div className="page-heading"><h1>{t('Your cart', 'আপনার কার্ট')}</h1><Link className="inline-link" href="/shop">{t('Continue shopping', 'কেনাকাটা চালিয়ে যান')}<Icon name="arrow" size={17}/></Link></div>
        {removed && <p className="feedback" role="status">{t('Item removed.', 'পণ্য সরানো হয়েছে।')} <button className="text-button" onClick={undo}>{t('Undo', 'ফেরত আনুন')}</button></p>}
        {cart.length ? <div className="checkout-grid">
          <div className="panel cart-lines">{cart.map(({ line, item, option }) => {
            const allocated = cart.filter(entry => entry.line.id === line.id && entry.line.variant === line.variant).reduce((sum, entry) => sum + entry.line.quantity, 0);
            return <article className="cart-line" key={key(line)}>
              <Image src={imagePath(item.image)} alt="" width={100} height={100}/>
              <div><Link className="product-name" href={'/p/' + item.id}>{t(item.name, item.bn)}</Link><p className="small muted">{t(option.label, option.bn)} · {money(option.price)}</p>{line.vehicle && <p className="small muted">{vehicles.find(entry => entry.id === line.vehicle)?.label}</p>}
                <button className="text-button" onClick={() => remove(line)}>{t('Remove', 'সরান')}</button></div>
              <div className="line-total"><strong>{money(line.quantity * option.price)}</strong><div className="stepper">
                <button className="icon" aria-label={t('Decrease quantity', 'পরিমাণ কমান')} disabled={line.quantity <= 1} onClick={() => updateQuantity(line, line.quantity - 1)}><Icon name="minus" size={16}/></button><span>{line.quantity}</span>
                <button className="icon" aria-label={t('Increase quantity', 'পরিমাণ বাড়ান')} disabled={allocated >= option.stock} onClick={() => updateQuantity(line, line.quantity + 1)}><Icon name="plus" size={16}/></button></div></div>
            </article>;
          })}</div>
          {summary(true)}
        </div> : <div className="panel empty"><h2>{t('Your cart is empty', 'আপনার কার্ট খালি')}</h2><Link className="button primary" href="/shop">{t('Browse parts', 'পণ্য দেখুন')}</Link></div>}
      </>}
      {route === 'checkout' && <>
        <Link className="back inline-link" href="/cart"><Icon name="back" size={18}/>{t('Back to cart', 'কার্টে ফিরে যান')}</Link>
        <div className="page-heading"><h1>{t('Guest checkout', 'গেস্ট চেকআউট')}</h1></div>
        {!checkoutAvailable ? <div className="panel empty">
          <h2>{t('Checkout is temporarily unavailable', 'চেকআউট সাময়িকভাবে বন্ধ')}</h2>
          <p>{t('Your cart is saved in this browser. You can keep browsing.', 'কার্ট এই ব্রাউজারে সংরক্ষিত আছে। আপনি পণ্য দেখতে পারেন।')}</p>
          <Link className="button outline" href="/shop">{t('Browse parts', 'পণ্য দেখুন')}</Link>
        </div> : cart.length ? <div className="checkout-grid">
          <form className="checkout-form" onSubmit={placeOrder}>
            <div hidden={Boolean(review)}>
              <section className="panel fields"><h2>{t('Contact', 'যোগাযোগ')}</h2>
                <label>{t('Full name', 'পুরো নাম')}<input name="name" autoComplete="name" required maxLength={100}/></label>
                <label>{t('Mobile number', 'মোবাইল নম্বর')}<input type="tel" name="phone" autoComplete="tel" required pattern="[+0-9 .\-]{8,20}" title={t('Enter 8 to 20 phone number characters.', '৮ থেকে ২০ অক্ষরের ফোন নম্বর লিখুন।')}/></label>
                <label>{t('Email (optional)', 'ইমেইল (ঐচ্ছিক)')}<input name="email" type="email" autoComplete="email"/></label>
              </section>
              <section className="panel fields"><h2>{t('Fulfillment', 'ডেলিভারি পদ্ধতি')}</h2>
                <div className="choices">
                  <label><input type="radio" name="fulfillment" checked={!pickup} onChange={() => setPickup(false)}/>{t('Delivery', 'ডেলিভারি')}</label>
                  <label><input type="radio" name="fulfillment" checked={pickup} onChange={() => setPickup(true)}/>{t('Store pickup', 'দোকান থেকে সংগ্রহ')}</label>
                </div>
                {!pickup && <><label>{t('Delivery zone', 'ডেলিভারি এলাকা')}<select value={zoneId} onChange={event => setZoneId(event.target.value)}>{zones.map(zone => <option key={zone.id} value={zone.id}>{t(zone.en, zone.bn)}</option>)}</select></label>
                  <label>{t('Street address', 'ঠিকানা')}<input name="address" autoComplete="street-address" required maxLength={200}/></label></>}
              </section>
              <section className="panel fields"><h2>{t('Payment', 'পরিশোধ')}</h2><p>{t('Cash on delivery or at pickup', 'ডেলিভারি বা সংগ্রহের সময় নগদ পরিশোধ')}</p><p className="muted">{t('This is a sample order. No payment will be taken.', 'এটি একটি নমুনা অর্ডার। কোনো টাকা নেওয়া হবে না।')}</p></section>
            </div>
            {review && <section className="panel fields"><h2>{t('Review your order', 'অর্ডার যাচাই করুন')}</h2>
              {cart.map(({ line, item, option }) => <div className="review-row" key={key(line)}><span>{line.quantity} × {t(item.name, item.bn)}</span><strong>{money(line.quantity * option.price)}</strong></div>)}
              <p>{review.name} · {review.phone}{review.address && ' · ' + review.address}</p>
              <p>{pickup ? t('Store pickup', 'দোকান থেকে সংগ্রহ') : t('Delivery', 'ডেলিভারি') + ' · ' + t(zones.find(zone => zone.id === zoneId)?.en ?? '', zones.find(zone => zone.id === zoneId)?.bn ?? '')}</p>
              <button type="button" className="text-button" onClick={() => setReview(null)}>{t('Edit contact, delivery or payment', 'যোগাযোগ, ডেলিভারি বা পরিশোধ সম্পাদনা করুন')}</button>
            </section>}
            {orderError && <p className="feedback" role="alert">{orderError}</p>}
            <button className="button primary full order-button" disabled={submitted || !online}>{review ? t('Place order', 'অর্ডার করুন') + ' · ' + money(total) : t('Review order', 'অর্ডার যাচাই করুন')} <Icon name="arrow" size={17}/></button>
          </form>
          {summary(false)}
        </div> : <div className="panel empty"><h2>{t('Your cart is empty', 'আপনার কার্ট খালি')}</h2><Link className="button primary" href="/shop">{t('Browse parts', 'পণ্য দেখুন')}</Link></div>}
      </>}
      {route === 'confirmation' && <div className="panel empty receipt">
        {receipt ? <><div className="success-mark"><Icon name="check" size={28}/></div><h1>{t('Order placed', 'অর্ডার সম্পন্ন')}</h1><p>{t('Sample order reference', 'নমুনা অর্ডার নম্বর')} <strong>{receipt.ref}</strong></p>
          <p>{t('Payment due', 'পরিশোধ বাকি')} <strong>{money(receipt.total)}</strong></p><p>{receipt.pickup ? t('Sample estimate: ready next business day', 'নমুনা সময়: পরের কর্মদিবসে সংগ্রহ করুন') : t('Sample delivery estimate: 1–4 business days', 'নমুনা ডেলিভারি: ১–৪ কর্মদিবস')}</p>
          <Link className="button outline" href="/account">{t('View sample orders', 'নমুনা অর্ডার দেখুন')}</Link>
          {receipt.phoneSuffix && <Link className="button outline" href={'/track?ref=' + receipt.ref}>{t('Track order', 'অর্ডার ট্র্যাক করুন')}</Link>}</> :
          <><h1>{t('Order unavailable', 'অর্ডার পাওয়া যায়নি')}</h1><p>{t('Sample orders are available in the browser that placed them.', 'যে ব্রাউজারে অর্ডার করা হয়েছে, সেখানে নমুনা অর্ডার দেখা যাবে।')}</p></>}
        <Link className="button primary" href="/shop">{t('Continue shopping', 'কেনাকাটা চালিয়ে যান')}</Link>
      </div>}
      {route === 'request' && <div className="narrow"><div className="page-heading"><h1>{t('Request a part', 'পার্টের অনুরোধ')}</h1></div>
        <form className="panel fields" onSubmit={event => { event.preventDefault(); setSubmitted(true); }}><label>{t('Part name or number', 'পার্টের নাম বা নম্বর')}<input name="part" required maxLength={120}/></label>
          <label>{t('Vehicle and part details', 'বাহন ও পার্টের বিবরণ')}<textarea name="details" rows={4} maxLength={600}/></label><p className="muted">{t('Try the request form. Your details stay in this browser tab.', 'অনুরোধ ফর্মটি ব্যবহার করে দেখুন। তথ্য এই ব্রাউজার ট্যাবেই থাকবে।')}</p>
          <button className="button primary">{t('Preview request', 'অনুরোধের প্রিভিউ')}</button>
          {submitted && <p className="feedback" role="status">{t('Sample request ready for review.', 'নমুনা অনুরোধ যাচাইয়ের জন্য প্রস্তুত।')}</p>}
        </form></div>}
      {(route === 'guides' || route === 'help') && <HelpContent route={route} bn={bn}/>}
      {route === 'account' && <><div className="page-heading"><h1>{t('Account', 'অ্যাকাউন্ট')}</h1><div className="brand-links"><Link className="button outline" href="/track">{t('Track order', 'অর্ডার ট্র্যাক করুন')}</Link><Link className="button outline" href="/favorites">{t('Favorites', 'প্রিয় পণ্য')}</Link></div></div>
        <section className="panel fields"><h2>{t('Sample orders', 'নমুনা অর্ডার')}</h2>{receipts.length ? receipts.map(order => <Link className="review-row inline-link" key={order.ref} href={'/confirmation?ref=' + order.ref}>{order.ref}<strong>{money(order.total)}</strong></Link>) : <p>{t('No sample orders yet.', 'এখনও কোনো নমুনা অর্ডার নেই।')}</p>}</section>
        <section className="store-section"><h2>{t('Saved parts', 'সংরক্ষিত পণ্য')}</h2>{saved.length ? <div className="product-grid">{products.filter(item => saved.includes(item.id)).map(card)}</div> : <p>{t('No saved parts yet.', 'এখনও কোনো পণ্য সংরক্ষণ করেননি।')}</p>}</section>
      </>}
    </main>
    <SiteFooter bn={bn} compareLabel={compareLabel} supportPhone={supportPhone} openSupport={() => setSupportOpen(true)}/>
    {comparing.length > 0 && route !== 'compare' && !sticky && <Link className="button primary compare-dock" href="/compare"><Icon name="compare" size={18}/>{compareLabel}</Link>}
    {route === 'cart' && cart.length > 0 && <div className="cart-dock"><div><span>{t('Estimated total', 'আনুমানিক মোট')}</span><strong>{money(subtotal)}</strong></div><Link className="button primary" href="/checkout">{t('Checkout', 'চেকআউট')}<Icon name="arrow" size={17}/></Link></div>}
    {!sticky && <nav className="mobile-nav" aria-label={t('Main navigation', 'প্রধান নেভিগেশন')}>{navigation.map(item => <Link href={item.href} key={item.route} aria-current={route === item.route ? 'page' : undefined}><Icon name={item.icon}/><span>{item.text}{item.route === 'cart' && count > 0 ? ' (' + count + ')' : ''}</span></Link>)}</nav>}
    {supportOpen && <Modal label={t('How can we help?', 'কীভাবে সহায়তা করতে পারি?')} onClose={() => setSupportOpen(false)}>
      <div className="fields">
        <Link className="button outline" href="/track" onClick={() => setSupportOpen(false)}>{t('Track an order', 'অর্ডার ট্র্যাক করুন')}</Link>
        <Link className="button outline" href="/request" onClick={() => setSupportOpen(false)}>{t('Find a part', 'পার্ট খুঁজুন')}</Link>
        <Link className="button outline" href="/help" onClick={() => setSupportOpen(false)}>{t('Delivery, payment and returns', 'ডেলিভারি, পরিশোধ ও রিটার্ন')}</Link>
        {/^[1-9][0-9]{9,14}$/.test(supportPhone) && <>
          <a className="button primary" href={'https://wa.me/' + supportPhone} target="_blank" rel="noopener noreferrer">{t('Chat on WhatsApp', 'হোয়াটসঅ্যাপে চ্যাট করুন')}</a>
          <a className="button outline" href={'tel:+' + supportPhone}>{t('Call Motorbay', 'মোটরবেতে ফোন করুন')}</a>
        </>}
      </div>
    </Modal>}
    {garage && <Modal label={t('My Garage', 'আমার গ্যারেজ')} onClose={() => setGarage(false)}>
      <form className="fields" onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        updateState(current => ({ ...current, vehicle: String(data.get('vehicle') ?? '') }));
        setGarage(false);
      }}><label>{t('Select your vehicle', 'আপনার বাহন নির্বাচন করুন')}<select name="vehicle" defaultValue={vehicle}><option value="">{t('No vehicle selected', 'কোনো বাহন নির্বাচিত নয়')}</option>{vehicles.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <button className="button primary">{t('Save vehicle', 'বাহন সংরক্ষণ করুন')}</button></form>
    </Modal>}
    {filterOpen && <Modal label={t('Filters', 'ফিল্টার')} onClose={() => setFilterOpen(false)} sheet>
      <form className="fields" onSubmit={event => { event.preventDefault(); setFilterOpen(false); router.push(url({ ...filters, category: filterCategory, brand: filterBrand, fit: filterFit ? '1' : '' })); }}>
        <label>{t('Category', 'বিভাগ')}<select value={filterCategory} onChange={event => setFilterCategory(event.target.value)}><option value="">{t('All parts', 'সব পণ্য')}</option>{categories.map(item => <option key={item.id} value={item.id}>{t(item.en, item.bn)}</option>)}</select></label>
        <label>{t('Brand', 'ব্র্যান্ড')}<select aria-label={t('Brand', 'ব্র্যান্ড')} value={filterBrand} onChange={event => setFilterBrand(event.target.value)}><option value="">{t('All brands', 'সব ব্র্যান্ড')}</option>{brands.map(name => <option key={name}>{name}</option>)}</select></label>
        {vehicle && <label className="checkbox"><input type="checkbox" checked={filterFit} onChange={event => setFilterFit(event.target.checked)}/>{t('Verified fit only', 'শুধু নিশ্চিত ফিট')}</label>}
        <button className="button primary">{t('Show ' + shownProducts(filterCategory, filterBrand, filterFit).length + ' results', shownProducts(filterCategory, filterBrand, filterFit).length.toLocaleString('bn-BD') + 'টি ফলাফল দেখুন')}</button>
      </form>
    </Modal>}
    {preview && <Modal label={t(preview.name, preview.bn)} onClose={() => setPreview(null)}>
      <div className="quick-preview">
        <Image src={imagePath(preview.image)} alt="" width={408} height={408}/>
        <p className="muted">{preview.brand} · {preview.code}</p>
        {previewOption ? <>
          {preview.variants.length > 1 && <label className="brand-filter">{t('Select an option', 'একটি অপশন বাছুন')}
            <select aria-label={t('Select an option', 'একটি অপশন বাছুন')} value={previewVariant} onChange={event => { setPreviewVariant(Number(event.target.value)); setNotice(''); }}>
              {preview.variants.map((option, index) => <option key={option.label} value={index}>{t(option.label, option.bn)}</option>)}
            </select>
          </label>}
          <p>{price(previewOption)} · {t(previewOption.label, previewOption.bn)} · {previewOption.stock ? t('In stock', 'স্টকে আছে') : t('Out of stock', 'স্টক নেই')}</p>
          {fitLabel(preview)}
          <button className="button primary" disabled={!previewOption.stock || fit(preview, vehicle) === 'excluded'} onClick={() => {
            if (add(preview, previewVariant, 1)) setPreview(null);
          }}>{t('Add to cart', 'কার্টে যোগ করুন')}</button>
          {notice && <p className="feedback" role="status">{notice}</p>}
        </> : <p>{t('Inquiry only', 'শুধু অনুসন্ধান')}</p>}
        <Link className="inline-link" href={'/p/' + preview.id}>{t('View full product', 'পণ্যের বিস্তারিত দেখুন')}<Icon name="arrow" size={16}/></Link>
      </div>
    </Modal>}
    {zoom && product && <Modal label={t(product.name, product.bn)} onClose={() => setZoom(false)}><Image className="zoom-image" src={imagePath(product.image)} alt={t(product.name, product.bn)} width={408} height={408}/></Modal>}
  </>;
}

function Modal({ label, onClose, children, sheet }: { label: string; onClose: () => void; children: React.ReactNode; sheet?: boolean }) {
  return <dialog className={sheet ? 'sheet' : ''} aria-label={label} ref={element => { if (element && !element.open) element.showModal(); }}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="modal-body"><div className="modal-head"><h2>{label}</h2><button className="icon" aria-label="Close / বন্ধ করুন" onClick={onClose}><Icon name="close"/></button></div>{children}</div>
  </dialog>;
}

function HelpContent({ route, bn }: { route: string; bn: boolean }) {
  const t = (en: string, bangla: string) => bn ? bangla : en;
  const guides = route === 'guides';
  const topics = guides ? [
    [t('Check fit before ordering', 'অর্ডারের আগে ফিট যাচাই করুন'), t('Add your vehicle in My Garage and check the fit result. If fit is unconfirmed, use Request a part with the manufacturer part number.', 'আমার গ্যারেজে বাহন যোগ করে ফিট যাচাই করুন। নিশ্চিত না হলে প্রস্তুতকারকের পার্ট নম্বর দিয়ে অনুরোধ করুন।')],
    [t('Choose the right oil and fluids', 'সঠিক তেল ও তরল বেছে নিন'), t('Match viscosity and specifications to your vehicle manual, then select a pack size on the product page.', 'বাহনের ম্যানুয়াল অনুযায়ী গ্রেড ও স্পেসিফিকেশন মিলিয়ে প্যাকের আকার বাছুন।')],
  ] : [
    [t('How to order', 'কীভাবে অর্ডার করবেন'), t('Add the correct variant to your cart. Choose delivery or pickup at checkout and review the total before you place the sample order.', 'সঠিক ভ্যারিয়েন্ট কার্টে যোগ করুন। ডেলিভারি বা সংগ্রহ বেছে নিয়ে নমুনা অর্ডারের মোট যাচাই করুন।')],
    [t('Delivery and payment', 'ডেলিভারি ও পরিশোধ'), t('The demo shows a delivery quote by zone at checkout and payment due on delivery or pickup.', 'চেকআউটে এলাকা অনুযায়ী ডেলিভারি খরচ ও নগদ পরিশোধের তথ্য দেখানো হয়।')],
    [t('Returns', 'রিটার্ন'), t('Return terms for the launch catalog will be published when the store is live.', 'স্টোর চালুর সময় রিটার্নের শর্ত প্রকাশ করা হবে।')],
  ];
  return <div className="narrow">
    <div className="page-heading"><h1>{guides ? t('Buying guides', 'কেনাকাটার নির্দেশিকা') : t('Help', 'সহায়তা')}</h1></div>
    <section className="panel fields">{topics.map(([title, description]) => <details key={title}><summary>{title}</summary><p>{description}</p></details>)}
      <div className="brand-links"><Link className="button outline" href="/request">{t('Request a part', 'পার্টের অনুরোধ')}</Link><Link className="button outline" href="/track">{t('Track order', 'অর্ডার ট্র্যাক করুন')}</Link></div>
    </section>
  </div>;
}
