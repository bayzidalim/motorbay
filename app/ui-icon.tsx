const paths: Record<string, React.ReactNode> = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></>,
  chat: <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H5l1.5-3A7.5 7.5 0 1 1 20 11.5Zm-11 .5h.01m3.5 0h.01m3.5 0h.01"/>,
  phone: <path d="m7 3 3 4-2 2a13 13 0 0 0 7 7l2-2 4 3-1 4A18 18 0 0 1 3 4l4-1Z"/>,
  external: <path d="M13 4h7v7m0-7-9 9m6 0v6H5V7h6"/>,
  cash: <><rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01m12 0h.01"/></>,
  compare: <><path d="M11 19H4m16 0h-5M4 5h7v10H4zM15 5h5v10h-5z"/></>,
  search: <><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></>,
  cart: <><path d="M3 4h2l2 11h11l2-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="17" cy="20" r="1"/></>,
  user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></>,
  car: <><path d="m5 11 2-5h10l2 5M5 17H4v-5l2-1h12l2 1v5h-1M6 17h12M6 14h1m10 0h1M6 17v2m12-2v2"/></>,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6"/>,
  back: <path d="m11 6-6 6 6 6M5 12h15"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  heart: <path d="M20 8.5c0 4-8 9-8 9s-8-5-8-9a4 4 0 0 1 8-1 4 4 0 0 1 8 1Z"/>,
  home: <path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>,
  shop: <><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  filter: <path d="M4 7h16M4 12h16M4 17h16M8 4v6m8-1v6m-7-1v6"/>,
  bolt: <path d="M13 2 4 14h7l-1 8 10-12h-7l1-8Z"/>,
  truck: <><path d="M3 5h12v12H3zM15 9h4l2 4v4h-6"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/></>,
  shield: <path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6l-7-3Zm-3 9 2 2 4-4"/>,
  pin: <><path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2"/></>,
};
export default function Icon({ name, size = 21 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
