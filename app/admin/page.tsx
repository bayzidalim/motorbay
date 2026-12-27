import Link from 'next/link';
import Image from 'next/image';
import Icon from '../ui-icon';
import { categories, products, vehicles } from '../catalog';
import { catalogRows, database, storageAvailable } from '../server/database';
import { nextStatuses, orderRows } from '../server/orders';
import { allowed, currentStaff } from '../server/staff';
import { adjustStock, login, logout, saveProduct, updateOrder } from './actions';
import './admin.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Staff admin', robots: { index: false, follow: false } };

const money = (minor: number) => '৳' + (minor / 100).toLocaleString('en-BD', { maximumFractionDigits: 2 });
const images = [...new Set(products.map(product => product.image))];

function ProductForm({ entry }: { entry?: Awaited<ReturnType<typeof catalogRows>>[number] }) {
  const product = entry?.product;
  return <form action={saveProduct} className="fields admin-form">
    <input type="hidden" name="version" value={entry?.version ?? 0}/>
    {product ? <input type="hidden" name="id" value={product.id}/> :
      <label>Product slug<input name="id" required maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="engine-filter"/></label>}
    <label>English name<input name="name" required defaultValue={product?.name} maxLength={160}/></label>
    <label>Bangla name<input name="bn" required defaultValue={product?.bn} maxLength={160}/></label>
    <label>Brand<input name="brand" required defaultValue={product?.brand} maxLength={60}/></label>
    <label>Part code<input name="code" required defaultValue={product?.code} maxLength={50}/></label>
    <label>Category<select name="category" defaultValue={product?.category}>{categories.map(item => <option key={item.id} value={item.id}>{item.en}</option>)}</select></label>
    <label>Catalog image<select name="image" defaultValue={product?.image}>{images.map(image => <option key={image}>{image}</option>)}</select></label>
    <fieldset className="admin-fit"><legend>Verified vehicle fit</legend>
      {vehicles.map(vehicle => <label className="checkbox" key={vehicle.id}><input type="checkbox" name="vehicles" value={vehicle.id} defaultChecked={product?.vehicles?.includes(vehicle.id)}/>{vehicle.label}</label>)}
    </fieldset>
    {!product?.restricted && <>
      {product?.variants.map((variant, index) => <fieldset className="admin-variant fields" key={index}>
        <legend>Option {index + 1}</legend>
        <label>Label<input name={'label' + index} required maxLength={80} defaultValue={variant.label}/></label>
        <label>Bangla label<input name={'labelBn' + index} required maxLength={80} defaultValue={variant.bn}/></label>
        <label>Price (৳)<input name={'price' + index} type="number" required min={1} max={10_000_000} defaultValue={variant.price}/></label>
      </fieldset>)}
      <fieldset className="admin-variant fields"><legend>{product ? 'Add an option (optional)' : 'First option'}</legend>
        <label>Option label<input name="newLabel" required={!product} maxLength={80}/></label>
        <label>Bangla option label<input name="newLabelBn" required={!product} maxLength={80}/></label>
        <label>Option price (৳)<input name="newPrice" type="number" required={!product} min={1} max={10_000_000}/></label>
      </fieldset>
    </>}
    <label className="checkbox"><input type="checkbox" name="published" defaultChecked={Boolean(entry?.published)}/> Published on storefront</label>
    <button className="button primary">Save product</button>
  </form>;
}

export default async function Admin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const value = (key: string) => typeof params[key] === 'string' ? params[key] : '';
  if (!storageAvailable()) return <main className="shell main admin-login">
    <Link href="/" className="back inline-link">← Motorbay storefront</Link>
    <h1>Staff admin unavailable</h1>
    <p className="panel">This deployment needs persistent storage before staff accounts and orders can be managed. Configure MONGODB_URI on the server.</p>
  </main>;
  const staff = await currentStaff();
  if (!staff) return <main className="shell main admin-login">
    <Link href="/" className="back inline-link">← Motorbay storefront</Link>
    <h1>Staff sign-in</h1>
    {value('error') && <p role="alert" className="feedback">Sign-in failed. Check your credentials or wait before retrying.</p>}
    <form action={login} className="panel fields">
      <label>Staff email<input type="email" name="email" autoComplete="username" required maxLength={254}/></label>
      <label>Password<input type="password" name="password" autoComplete="current-password" required maxLength={128}/></label>
      <label>Authenticator code<input name="code" autoComplete="one-time-code" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6}/></label>
      <button className="button primary">Sign in</button>
    </form>
  </main>;

  const editCatalog = allowed(staff, 'catalog');
  const operate = allowed(staff, 'operations');
  const viewOrders = operate || allowed(staff, 'finance');
  const tabs = [
    ...(editCatalog ? [['products', 'Products']] : []),
    ...(operate ? [['inventory', 'Inventory']] : []),
    ...(viewOrders ? [['orders', 'Orders']] : []),
    ...(staff.role === 'owner' ? [['audit', 'Audit log']] : []),
  ];
  const section = tabs.some(([id]) => id === value('section')) ? value('section') : tabs[0]?.[0];
  const catalog = (section === 'products' || section === 'inventory') ? await catalogRows() : [];
  const query = value('q').trim().toLowerCase();
  const date = value('date');
  const status = value('status');
  const orders = section === 'orders' ? (await orderRows()).filter(order =>
    (!status || order.status === status) &&
    (!date || order.snapshot.created.slice(0, 10) === date) &&
    (!query || order.ref.toLowerCase().includes(query) || order.snapshot.lines.some(line => line.code.toLowerCase().includes(query)))) : [];
  const auditEntries = section === 'audit' ? await (await database()).audit.find().sort({ time: -1 }).limit(100).toArray() : [];
  const productRows = catalog.filter(({ product, published }) =>
    (!query || [product.name, product.bn, product.code, product.brand].some(item => item.toLowerCase().includes(query))) &&
    (!status || (status === 'published' ? published : status === 'draft' && !published)));
  const sections = { products: 'Products', inventory: 'Inventory', orders: 'Order queue', audit: 'Audit log' };
  const icons = { products: 'shop', inventory: 'filter', orders: 'cart', audit: 'shield' };
  const active = section as keyof typeof sections;

  return <div className="admin-workspace">
    <aside className="admin-sidebar">
      <Link href="/admin" className="admin-brand"><span className="logo-mark"><Icon name="bolt" size={19}/></span>Motorbay admin</Link>
      <nav className="admin-nav" aria-label="Admin sections">
        {tabs.map(([id, name]) => <Link key={id} href={'/admin?section=' + id} aria-current={section === id ? 'page' : undefined}>
          <Icon name={icons[id as keyof typeof icons]} size={19}/>{name}
        </Link>)}
      </nav>
      <Link href="/" className="admin-storefront"><Icon name="external" size={18}/>Storefront</Link>
    </aside>
    <main className="admin">
      <header className="admin-account">
        <span className="admin-account-icon"><Icon name="user" size={20}/></span>
        <div><strong>{staff.email}</strong><small>{staff.role}</small></div>
        <form action={logout}><button className="button outline">Sign out</button></form>
      </header>
      <div className="admin-content">
        <div className="page-heading">
          <h1>{sections[active]}</h1>
          {section === 'products' && <Link href="/admin?section=products&add=1#product-form" className="button primary"><Icon name="plus" size={18}/>Add product</Link>}
        </div>
    {value('error') && <p role="alert" className="feedback">{value('error') === 'permission' ? 'You do not have permission for that action.' : value('error')}</p>}
    {value('saved') === '1' && <p role="status" className="feedback">Changes saved.</p>}

    {section === 'products' && <>
      <dl className="admin-metrics">
        <div><dt>Catalog products</dt><dd>{catalog.length}</dd></div>
        <div><dt>Published</dt><dd>{catalog.filter(entry => entry.published).length}</dd></div>
        <div><dt>Drafts</dt><dd>{catalog.filter(entry => !entry.published).length}</dd></div>
        <div><dt>Low-stock options</dt><dd>{catalog.flatMap(entry => entry.product.variants).filter(option => option.stock < 5).length}</dd></div>
      </dl>
      {value('add') === '1' && <section id="product-form" className="panel admin-card"><h2>New product</h2><ProductForm/></section>}
      <form className="panel fields admin-filters">
        <input type="hidden" name="section" value="products"/>
        <label>Search products<input name="q" defaultValue={value('q')} placeholder="Name, brand or part code"/></label>
        <label>Publication<select name="status" defaultValue={status}><option value="">All products</option><option value="published">Published</option><option value="draft">Draft</option></select></label>
        <button className="button outline"><Icon name="search" size={17}/>Filter products</button>
      </form>
      <div className="admin-product-list">
        <div className="admin-product-row admin-product-head" aria-hidden="true"><span>Product</span><span>Part code</span><span>Price</span><span>Stock</span><span>Status</span></div>
        {productRows.map(entry => {
          const { product, published } = entry;
          const stock = product.variants.reduce((sum, option) => sum + option.stock, 0);
          const price = product.variants.length ? Math.min(...product.variants.map(option => option.price)) : null;
          return <details className="admin-product" key={entry.id + ':' + entry.version}>
            <summary className="admin-product-row">
              <span className="admin-product-name"><Image src={'/images/' + product.image + '.webp'} alt="" width={44} height={44}/><span><strong>{product.name}</strong><small>{product.brand}</small></span></span>
              <span>{product.code}</span><span>{price === null ? '—' : money(price * 100)}</span><span>{stock}</span>
              <span className={'admin-status ' + (published ? 'published' : '')}>{published ? 'Published' : 'Draft'}</span>
            </summary>
            <div className="admin-product-editor"><ProductForm entry={entry}/></div>
          </details>;
        })}
        {!productRows.length && <p className="empty">No products match these filters.</p>}
      </div>
    </>}
    {section === 'inventory' && <>
      <p className="muted">Available stock excludes units reserved by open orders.</p>
      <div className="admin-cards">{catalog.flatMap(entry => entry.product.variants.map((option, index) => <section className="panel fields" key={entry.id + ':' + index + ':' + entry.version}>
        <h3>{entry.product.name}</h3><p>{entry.product.code} · {option.label}</p>
        <p><strong>{option.stock} available</strong>{option.stock < 5 && ' · Low stock'}</p>
        <form action={adjustStock} className="fields">
          <input type="hidden" name="id" value={entry.id}/><input type="hidden" name="version" value={entry.version}/><input type="hidden" name="variant" value={index}/>
          <label>New available stock<input name="available" type="number" required min={0} max={1_000_000} defaultValue={option.stock}/></label>
          <label>Reason<input name="reason" required maxLength={240}/></label>
          <label className="checkbox"><input type="checkbox" name="confirmed" required/> Confirm stock adjustment</label>
          <button className="button outline">Update stock</button>
        </form>
      </section>))}</div>
    </>}
    {section === 'orders' && <>
      <form className="panel fields admin-filters">
        <input type="hidden" name="section" value="orders"/>
        <label>Reference or part code<input name="q" defaultValue={value('q')}/></label>
        <label>Order date (UTC)<input name="date" type="date" defaultValue={date}/></label>
        <label>Status<select name="status" defaultValue={status}><option value="">All statuses</option>{['pending','confirmed','packing','ready','collected','dispatched','delivered','cancelled'].map(item => <option key={item}>{item}</option>)}</select></label>
        <button className="button outline">Filter orders</button>
      </form>
      <div className="admin-cards">{orders.map(order => {
        const next = nextStatuses(order.status, order.snapshot.pickup);
        return <section className="panel fields" key={order.ref + ':' + order.version}>
          <h3>{order.ref}</h3><p>{order.status} · {order.snapshot.pickup ? 'Pickup' : 'Delivery'} · {money(order.snapshot.totalMinor)}</p>
          <details><summary>Order details</summary>
            <p>{order.snapshot.name} · {order.snapshot.phone}</p>
            {order.snapshot.email && <p>{order.snapshot.email}</p>}
            {order.snapshot.address && <p>{order.snapshot.address}</p>}
            <p>{new Date(order.snapshot.created).toLocaleString('en-BD', {timeZone: 'Asia/Dhaka'})}</p>
            <ul>{order.snapshot.lines.map((line, index) => <li key={index}>{line.quantity} × {line.name} · {line.code} · {line.label}</li>)}</ul>
            {order.snapshot.tracking && <p>Shipment reference · {order.snapshot.tracking}</p>}
          </details>
          {operate && next.length > 0 && <form action={updateOrder} className="fields">
            <input type="hidden" name="ref" value={order.ref}/><input type="hidden" name="version" value={order.version}/>
            <label>Next status<select name="status">{next.map(item => <option key={item}>{item}</option>)}</select></label>
            {next.includes('dispatched') && <label>Shipment reference<input name="tracking" maxLength={100}/></label>}
            <label>Reason<input name="reason" required maxLength={240}/></label>
            <button className="button outline">Update order</button>
          </form>}
        </section>;
      })}</div>
      {!orders.length && <p className="panel empty">No orders match these filters.</p>}
    </>}
    {section === 'audit' && <>
      <div className="admin-cards">{auditEntries.map(entry => <details className="panel admin-card" key={String(entry._id)}>
        <summary>{String(entry.action)} · {String(entry.subject)}</summary>
        <p>{String(entry.actor)} · {entry.time.toISOString()}</p>
        {entry.detail && <pre>{String(entry.detail)}</pre>}
      </details>)}</div>
      {!auditEntries.length && <p className="panel empty">No audit events yet.</p>}
    </>}
      </div>
    </main>
  </div>;
}
