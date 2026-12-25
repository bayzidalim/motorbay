import Link from 'next/link';
import Icon from './ui-icon';

const cityMap = 'https://www.google.com/maps/search/?api=1&query=Dhaka%2C%20Bangladesh';

export default function SiteFooter({ bn, compareLabel, supportPhone, openSupport }: {
  bn: boolean;
  compareLabel: string;
  supportPhone: string;
  openSupport: () => void;
}) {
  const t = (en: string, bangla: string) => bn ? bangla : en;
  const hasPhone = /^[1-9][0-9]{9,14}$/.test(supportPhone);
  const links = [
    ['/account', t('My account', 'আমার অ্যাকাউন্ট')],
    ['/track', t('Order tracking', 'অর্ডার ট্র্যাকিং')],
    ['/favorites', t('Favorites', 'প্রিয় পণ্য')],
    ['/compare', compareLabel],
    ['/offers', t('Offers', 'অফার')],
    ['/guides', t('Buying guides', 'কেনাকাটার নির্দেশিকা')],
    ['/request', t('Request a part', 'পার্টের অনুরোধ')],
    ['/help', t('Delivery and returns', 'ডেলিভারি ও রিটার্ন')],
  ];

  return <footer className="site-footer">
    <div className="shell footer-grid">
      <section className="footer-intro" aria-label="Motorbay">
        <Link href="/" className="logo footer-logo" aria-label={t('Motorbay home', 'মোটরবে হোম')}>
          <span className="logo-mark"><Icon name="bolt" size={21}/></span>
          <span>motor<span>bay</span><small>AUTO &amp; MOTO PARTS</small></span>
        </Link>
        <p>{t('Car and motorcycle parts, oils, and essentials for drivers across Bangladesh.', 'বাংলাদেশের চালকদের জন্য গাড়ি ও মোটরসাইকেলের যন্ত্রাংশ, তেল ও প্রয়োজনীয় পণ্য।')}</p>
        <div className="footer-actions">
          <button className="icon" onClick={openSupport} aria-label={t('Support', 'সহায়তা')}><Icon name="chat"/></button>
          <Link className="icon" href="/request" aria-label={t('Request a part', 'পার্টের অনুরোধ')}><Icon name="mail"/></Link>
          {hasPhone && <>
            <a className="icon" href={'tel:+' + supportPhone} aria-label={t('Call Motorbay', 'মোটরবেতে ফোন করুন')}><Icon name="phone"/></a>
            <a className="icon" href={'https://wa.me/' + supportPhone} aria-label={t('Chat on WhatsApp', 'হোয়াটসঅ্যাপে চ্যাট করুন')}><Icon name="chat"/></a>
          </>}
        </div>
      </section>

      <nav className="footer-nav" aria-labelledby="footer-links">
        <h2 id="footer-links">{t('Useful links', 'দরকারি লিংক')}</h2>
        <ul>{links.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</ul>
      </nav>

      <section aria-labelledby="footer-location">
        <h2 id="footer-location">{t('Location', 'অবস্থান')}</h2>
        <a className="footer-map" href={cityMap} aria-label={t('Explore Dhaka on Google Maps', 'গুগল ম্যাপে ঢাকা দেখুন')}>
          <span className="map-pin"><Icon name="pin" size={25}/></span>
          <strong>{t('Dhaka', 'ঢাকা')}</strong>
          <span>{t('Bangladesh', 'বাংলাদেশ')}</span>
        </a>
        <a className="footer-detail" href={cityMap}><Icon name="external" size={17}/>{t('Open in Google Maps', 'গুগল ম্যাপে খুলুন')}</a>
      </section>

      <section aria-labelledby="footer-contact">
        <h2 id="footer-contact">{t('Need help?', 'সহায়তা প্রয়োজন?')}</h2>
        <ul className="footer-contact">
          <li><Icon name="pin" size={18}/><span>{t('Dhaka, Bangladesh', 'ঢাকা, বাংলাদেশ')}<small>{t('Demo location', 'নমুনা অবস্থান')}</small></span></li>
          <li><Icon name="mail" size={18}/><span>help@motorbay.example<small>{t('Demo email', 'নমুনা ইমেইল')}</small></span></li>
          {hasPhone && <li><Icon name="phone" size={18}/><a href={'tel:+' + supportPhone}>+{supportPhone}</a></li>}
          <li><Icon name="chat" size={18}/><button className="text-button" onClick={openSupport}>{t('Motorbay support', 'মোটরবে সহায়তা')}</button></li>
        </ul>
      </section>
    </div>

    <div className="footer-base">
      <div className="shell footer-base-row">
        <small>© {new Date().getFullYear()} Motorbay</small>
        <div className="footer-services">
          <span><Icon name="cash" size={18}/>{t('Cash on delivery', 'ক্যাশ অন ডেলিভারি')}</span>
          <span><Icon name="truck" size={18}/>{t('Nationwide delivery', 'সারা দেশে ডেলিভারি')}</span>
        </div>
        <div className="vayu-links">
          <span>{t('Site made by', 'সাইট নির্মাণে')} <a href="https://vayu.it.com/">vayu.it.com</a></span>
          <a href="mailto:support@vayu.it.com">support@vayu.it.com</a>
          <a href="https://vayu.it.com/contact">{t('Contact Vayu', 'ভায়ুর সঙ্গে যোগাযোগ')}</a>
        </div>
      </div>
    </div>
  </footer>;
}
