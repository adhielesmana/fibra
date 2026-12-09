import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/lib/auth';
import { Activity, ArrowRight, ArrowUpRight, Bell, Cable, Check, ChevronDown, CircleDollarSign, ClipboardList, Clock3, Command, CreditCard, FileText, Filter, Gauge, Globe2, Headphones, Layers3, Leaf, LogOut, MapPin, Menu, Network, Play, Plus, Rocket, Search, Server, ShieldCheck, Signal, SlidersHorizontal, Sparkles, Wallet, X, Zap } from 'lucide-react';
import { Link, Redirect, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import {
  getGetDashboardQueryKey, getGetProviderInventoryQueryKey, getGetWorkspaceContextQueryKey,
  getListInvoicesQueryKey, getListMarketplaceInventoryQueryKey, getListSubscriptionsQueryKey,
  useCreateDemarcation, useCreateInvoiceReminder, useCreateOdp, useCreateOdpGroup,
  useCreateWorkspace, useGetDashboard, useGetProviderInventory,
  useGetWorkspaceContext, useListInvoices, useListMarketplaceInventory, useListSubscriptions,
  useSetPriceRule, useUpdateInvoice, useUpdateOdp, useUpdateSubscription,
} from '@workspace/api-client-react';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CapacityLegend, FiberMap, LocationPicker, MapLegend, providerColor, type MapPoint, type PickedLocation } from '@/components/fiber-map';
import { fetchOrders, reserveOrder } from '@/lib/orders';
import NotFound from '@/pages/not-found';
import OrdersPage from '@/pages/orders';
import PlatformAdmin from '@/pages/platform-admin';
import WalletPage from '@/pages/wallet';
import '@/index.css';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function Brand({ inverse = false }: { inverse?: boolean }) {
  return <span className={`brand ${inverse ? 'brand-inverse' : ''}`}><span className="brand-mark"><i /><i /><i /><i /></span><span>fibra</span></span>;
}
function Btn({ children, onClick, variant = 'primary', type = 'button', disabled = false, className = '', testId }: { children: ReactNode; onClick?: () => void; variant?: 'primary' | 'outline' | 'quiet' | 'danger'; type?: 'button' | 'submit'; disabled?: boolean; className?: string; testId?: string }) {
  return <button data-testid={testId} type={type} disabled={disabled} onClick={onClick} className={`btn btn-${variant} ${className}`}>{children}</button>;
}
function Field({ label, value, onChange, placeholder, type = 'text', required = false, min, step, testId }: { label: string; value: string | number; onChange: (v: string) => void; placeholder?: string; type?: string; required?: boolean; min?: string; step?: string; testId?: string }) {
  return <label className="field"><span>{label}</span><input data-testid={testId} required={required} type={type} value={value} min={min} step={step} onChange={e => onChange(e.target.value)} placeholder={placeholder} /></label>;
}
function SelectField({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return <label className="field"><span>{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{children}</select></label>;
}
function SectionTitle({ eyebrow, title, detail, right }: { eyebrow: string; title: string; detail?: string; right?: ReactNode }) {
  return <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>{right && <div className="section-actions">{right}</div>}</div>;
}
function Loading({ label = 'Loading your workspace' }: { label?: string }) {
  return <div className="loading-state"><span className="skeleton-dot" /><div><span className="skeleton-line wide" /><span className="skeleton-line" /></div><small>{label}</small></div>;
}
function Problem({ retry }: { retry: () => void }) {
  return <div className="state-panel"><div className="state-icon alert-icon"><Signal size={19} /></div><h3>Connection interrupted</h3><p>Your network data could not be reached. Nothing has been changed.</p><Btn variant="outline" onClick={retry}>Try again</Btn></div>;
}
function Empty({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="state-panel"><div className="state-icon"><Network size={20} /></div><h3>{title}</h3><p>{description}</p>{action}</div>;
}
function Status({ value }: { value: string }) {
  return <span className={`status status-${value}`}>{value.replace('_', ' ')}</span>;
}
function money(amount: number | null | undefined, currency = 'IDR') {
  if (amount == null) return '—';
  try { return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount); } catch { return `${currency} ${amount.toFixed(2)}`; }
}
function date(value: string) { return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value)); }

function AuthPages({ signup = false }: { signup?: boolean }) {
  const { signIn, signUp } = useAuth();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setPending(true);
    try {
      if (signup) await signUp(email, username, password);
      else await signIn(email, password);
      setLocation('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete the request.');
    } finally {
      setPending(false);
    }
  };

  return <main className="auth-scene">
    <div className="auth-aside"><Link href="/" className="auth-brand"><Brand inverse /></Link><div className="auth-pitch"><div className="micro-label"><span className="live-pulse" /> NETWORK OPERATIONS, CONNECTED</div><h1>Make the last mile<br /><em>make sense.</em></h1><p>One clear view of capacity, pricing and service across every fiber partner.</p><div className="auth-foot"><span>FTTH, without the blind spots.</span><span className="font-mono">FIBRA / 01</span></div></div><div className="auth-waves"><i /><i /><i /><i /></div></div>
    <div className="auth-main"><Link href="/" className="auth-mobile-brand"><Brand /></Link>
      <form className="auth-card" onSubmit={submit}>
        <div className="eyebrow">{signup ? 'JOIN FIBRA' : 'WELCOME BACK'}</div>
        <h1>{signup ? 'Create your account' : 'Sign in to Fibra'}</h1>
        <p className="auth-subtitle">{signup ? 'Create an account, then set up your provider or ISP workspace.' : 'Continue to your network workspace.'}</p>
        <label className="field"><span>Email</span><input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" /></label>
        {signup && <label className="field"><span>Username</span><input autoComplete="username" required minLength={3} maxLength={64} value={username} onChange={e => setUsername(e.target.value)} placeholder="e.g. network-ops" /></label>}
        <label className="field"><span>Password</span><input type="password" autoComplete={signup ? 'new-password' : 'current-password'} required minLength={8} value={password} onChange={e => setPassword(e.target.value)} placeholder={signup ? 'At least 8 characters' : 'Your password'} /></label>
        {error && <p className="form-error">{error}</p>}
        <Btn type="submit" disabled={pending}>{pending ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</Btn>
        <p className="auth-switch">{signup ? <>Already have an account? <Link href="/sign-in">Sign in</Link></> : <>New to Fibra? <Link href="/sign-up">Create an account</Link></>}</p>
      </form>
    </div>
  </main>;
}

function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const context = useGetWorkspaceContext({ query: { enabled: !!isLoaded && !!isSignedIn, queryKey: getGetWorkspaceContextQueryKey(), retry: false } });
  if (isLoaded && isSignedIn) {
    if (context.isLoading) return <Loading label="Checking your workspace" />;
    if (context.isError) return <Problem retry={() => void context.refetch()} />;
    return <Redirect to={context.data?.isSuperadmin ? "/admin" : "/portal"} />;
  }
  return <main className="lp">
    <header className="lp-nav">
      <Link href="/" className="logo-link"><Brand /></Link>
      <nav className="lp-nav-links">
        <a href="#network">Network</a>
        <a href="#how-it-works">How it works</a>
        <a href="#why">Why Fibra</a>
      </nav>
      <div className="lp-nav-actions">
        <Link href="/sign-in" className="lp-btn lp-btn-outline">Sign in</Link>
        <Link href="/sign-up" className="lp-btn lp-btn-primary">Get started</Link>
      </div>
    </header>

    <section className="lp-hero">
      <div className="lp-hero-inner">
        <div className="lp-hero-copy reveal">
          <span className="lp-badge"><span className="lp-dot" /> Open-access FTTH infrastructure</span>
          <h1>FTTH fabric network<br /><span>infrastructure as a service.</span></h1>
          <p>Publish real capacity, find the right port, and reserve wholesale fiber access on one unified map — with transparent recurring pricing and no guesswork.</p>
          <div className="lp-actions">
            <Link href="/sign-up" className="lp-btn lp-btn-primary">Get a demo <ArrowRight size={17} /></Link>
            <a href="#how-it-works" className="lp-btn lp-btn-ghost"><Play size={15} /> See how it works</a>
          </div>
          <ul className="lp-features">
            <li><span className="lp-feature-ico"><Zap size={20} /></span><b>Faster deployment</b></li>
            <li><span className="lp-feature-ico"><Layers3 size={20} /></span><b>Scalable &amp; flexible</b></li>
            <li><span className="lp-feature-ico"><ShieldCheck size={20} /></span><b>Carrier-grade reliability</b></li>
            <li><span className="lp-feature-ico"><CircleDollarSign size={20} /></span><b>Cost-efficient OPEX model</b></li>
          </ul>
        </div>
        <div className="lp-hero-art reveal-delay" aria-label="Diagram of an FTTH fabric network from core to homes">
          <svg viewBox="0 0 600 460" role="img" aria-label="FTTH fabric network connecting core infrastructure, OLT, ODP and homes">
            <defs>
              <linearGradient id="lpLink" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#3b82f6" />
                <stop offset="1" stopColor="#22d3ee" />
              </linearGradient>
              <linearGradient id="lpCloud" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#e6f0ff" />
                <stop offset="1" stopColor="#a9c8ff" />
              </linearGradient>
              <filter id="lpGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="3" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>

            <g fill="none" stroke="url(#lpLink)" strokeWidth="3" strokeLinecap="round" filter="url(#lpGlow)" opacity="0.9">
              <path d="M300 164 L300 238" />
              <path d="M300 164 C300 200 200 205 165 250" />
              <path d="M300 164 C300 200 400 205 435 250" />
              <path d="M170 300 L245 300" />
              <path d="M345 300 L395 300" />
              <path d="M475 292 C500 292 506 312 515 330" />
            </g>
            <g fill="#60a5fa" filter="url(#lpGlow)">
              <circle cx="300" cy="164" r="3.5" /><circle cx="300" cy="238" r="3.5" />
              <circle cx="245" cy="300" r="3" /><circle cx="345" cy="300" r="3" />
            </g>

            <g>
              <circle cx="262" cy="86" r="30" fill="url(#lpCloud)" />
              <circle cx="300" cy="68" r="40" fill="url(#lpCloud)" />
              <circle cx="340" cy="88" r="27" fill="url(#lpCloud)" />
              <rect x="258" y="84" width="84" height="28" rx="14" fill="url(#lpCloud)" />
              <text x="300" y="103" textAnchor="middle" className="lp-node-title">NaaS</text>
            </g>
            <g className="lp-callout"><rect x="232" y="124" width="136" height="30" rx="15" /><text x="300" y="143" textAnchor="middle">FTTH fabric network</text></g>

            <g>
              <rect x="60" y="250" width="110" height="96" rx="12" className="lp-node-box" />
              <rect x="80" y="286" width="13" height="44" rx="2" className="lp-node-ico" opacity="0.9" />
              <rect x="100" y="278" width="13" height="52" rx="2" className="lp-node-ico" opacity="0.72" />
              <rect x="120" y="292" width="13" height="38" rx="2" className="lp-node-ico" opacity="0.9" />
              <rect x="140" y="284" width="13" height="46" rx="2" className="lp-node-ico" opacity="0.72" />
            </g>
            <g className="lp-callout"><rect x="46" y="356" width="138" height="30" rx="15" /><text x="115" y="375" textAnchor="middle">Core network</text></g>

            <g>
              <rect x="245" y="238" width="100" height="96" rx="12" className="lp-node-box" />
              <rect x="262" y="256" width="66" height="13" rx="3" className="lp-node-ico" opacity="0.85" />
              <rect x="262" y="276" width="66" height="13" rx="3" className="lp-node-ico" opacity="0.7" />
              <circle cx="272" cy="304" r="3" fill="#22d3ee" /><circle cx="285" cy="304" r="3" fill="#22d3ee" /><circle cx="298" cy="304" r="3" fill="#22d3ee" />
            </g>
            <g className="lp-callout"><rect x="232" y="344" width="126" height="30" rx="15" /><text x="295" y="363" textAnchor="middle">OLT · central access</text></g>

            <g>
              <rect x="395" y="250" width="80" height="84" rx="12" className="lp-node-box" />
              <path d="M415 284 h40 M435 264 v40" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" opacity="0.85" />
              <circle cx="417" cy="312" r="3" fill="#22d3ee" /><circle cx="435" cy="312" r="3" fill="#22d3ee" /><circle cx="453" cy="312" r="3" fill="#22d3ee" />
            </g>
            <g className="lp-callout"><rect x="385" y="344" width="100" height="30" rx="15" /><text x="435" y="363" textAnchor="middle">ODP · shared</text></g>

            <g>
              <path d="M505 302 l30 -24 l30 24 v44 h-60 z" className="lp-node-box" />
              <path d="M520 316 h12 v12 h-12 z" fill="#bfdbfe" />
              <path d="M524 272 a16 16 0 0 1 22 0" fill="none" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M520 263 a24 24 0 0 1 30 0" fill="none" stroke="#60a5fa" strokeWidth="2.5" strokeLinecap="round" opacity="0.7" />
            </g>
            <g className="lp-callout"><rect x="486" y="356" width="120" height="30" rx="15" /><text x="546" y="375" textAnchor="middle">Homes / customers</text></g>
          </svg>
        </div>
      </div>
    </section>

    <section className="lp-what" id="network">
      <div className="lp-what-left">
        <h2>What is Fibra?</h2>
        <p>A B2B open-access FTTH marketplace where infrastructure providers publish ODP/FAT ports and ISPs find, reserve, provision, and manage wholesale ports on a unified GIS map.</p>
      </div>
      <div className="lp-what-right" id="how-it-works">
        <span className="lp-eyebrow">How it works</span>
        <div className="lp-steps">
          <article><span className="lp-step-ico"><Server size={22} /></span><b>Providers publish ports</b></article>
          <span className="lp-arrow" aria-hidden="true"><ArrowRight size={18} /></span>
          <article><span className="lp-step-ico"><Search size={22} /></span><b>ISPs find capacity</b></article>
          <span className="lp-arrow" aria-hidden="true"><ArrowRight size={18} /></span>
          <article><span className="lp-step-ico"><Network size={22} /></span><b>Reserve &amp; provision</b></article>
          <span className="lp-arrow" aria-hidden="true"><ArrowRight size={18} /></span>
          <article><span className="lp-step-ico"><Gauge size={22} /></span><b>Serve subscribers</b></article>
        </div>
      </div>
    </section>

    <section className="lp-why" id="why">
      <div className="lp-why-inner">
        <h2>Why choose Fibra?</h2>
        <div className="lp-card-grid">
          <article className="lp-card"><span className="lp-card-ico"><Rocket size={24} /></span><h3>Go to market faster</h3><p>Use ready partner fiber to launch or expand your services quickly.</p></article>
          <article className="lp-card"><span className="lp-card-ico"><Layers3 size={24} /></span><h3>Built to scale</h3><p>Flexible capacity and coverage to grow with your business.</p></article>
          <article className="lp-card"><span className="lp-card-ico"><ShieldCheck size={24} /></span><h3>Reliable &amp; secure</h3><p>Carrier-grade design with proactive monitoring and audit trails.</p></article>
          <article className="lp-card"><span className="lp-card-ico"><Leaf size={24} /></span><h3>Lower total cost</h3><p>Shift from heavy CAPEX to a predictable, pay-as-you-grow OPEX model.</p></article>
        </div>
      </div>
    </section>

    <section className="lp-cta">
      <div className="lp-cta-inner">
        <div className="lp-cta-copy">
          <h2>Ready to launch your<br />FTTH services?</h2>
          <p>Get the network infrastructure, coverage, and operational support you need — as a service.</p>
          <div className="lp-actions">
            <Link href="/sign-up" className="lp-btn lp-btn-light">Get started today <ArrowRight size={17} /></Link>
            <Link href="/sign-in" className="lp-btn lp-btn-ghost-light"><Headphones size={16} /> Talk to an expert</Link>
          </div>
        </div>
        <ul className="lp-stats">
          <li><span className="lp-stat-ico"><MapPin size={20} /></span><b>One map</b><span>Unified inventory across every partner</span></li>
          <li><span className="lp-stat-ico"><Signal size={20} /></span><b>Zero guesswork</b><span>Live availability and transparent pricing</span></li>
          <li><span className="lp-stat-ico"><ShieldCheck size={20} /></span><b>100% audited</b><span>Every order and financial transition</span></li>
        </ul>
      </div>
    </section>

    <footer className="lp-footer">
      <Link href="/" className="logo-link"><Brand /></Link>
      <span>Wholesale fiber access, on one workspace.</span>
      <span className="font-mono">FIBRA / FTTH</span>
    </footer>
  </main>;
}

function Guard({ children, providerOnly = false, ispOnly = false }: { children: ReactNode; providerOnly?: boolean; ispOnly?: boolean }) {
  const { isLoaded, isSignedIn } = useAuth();
  const context = useGetWorkspaceContext({ query: { enabled: !!isLoaded && !!isSignedIn, queryKey: getGetWorkspaceContextQueryKey(), retry: false } });
  if (!isLoaded) return <Loading label="Checking your secure session" />;
  if (!isSignedIn) return <Redirect to="/" />;
  if (context.isLoading) return <Loading />;
  if (context.isError) return <Problem retry={() => void context.refetch()} />;
  if (context.data?.isSuperadmin) return <Redirect to="/admin" />;
  if (context.data?.needsOnboarding || !context.data?.workspace) return <Redirect to="/onboarding" />;
  if (providerOnly && context.data.workspace.kind !== 'provider') return <Redirect to="/portal" />;
  if (ispOnly && context.data.workspace.kind !== 'isp') return <Redirect to="/portal" />;
  return <>{children}</>;
}

function Shell({ children, title = 'Workspace' }: { children: ReactNode; title?: string }) {
  const [location, setLocation] = useLocation();
  const { signOut, user } = useAuth();
  const [navOpen, setNavOpen] = useState(false);
  const context = useGetWorkspaceContext();
  const kind = context.data?.workspace?.kind;
  const isPlatformAdmin = !!context.data?.isSuperadmin;
  const ordersQuery = useQuery({ queryKey: ['orders'], queryFn: fetchOrders, enabled: !!kind, refetchInterval: 30000 });
  const openOrders = (ordersQuery.data ?? []).filter(order => !['ACTIVE', 'TERMINATED', 'CANCELLED', 'EXPIRED', 'SUSPENDED'].includes(order.status)).length;
  const navItems = isPlatformAdmin ? [
    { href: '/admin', label: 'Platform admin', icon: ShieldCheck },
  ] : [
    { href: '/portal', label: 'Overview', icon: Command },
    ...(kind === 'isp' ? [{ href: '/marketplace', label: 'Marketplace', icon: Search }] : []),
    ...(kind === 'provider' ? [{ href: '/provider/inventory', label: 'Inventory', icon: Network }] : []),
    { href: '/orders', label: 'Orders', icon: ClipboardList },
    { href: '/subscriptions', label: 'Subscriptions', icon: Cable },
    { href: '/invoices', label: 'Invoices', icon: FileText },
    { href: '/wallet', label: 'Wallet', icon: Wallet },
  ];
  return <div className="app-shell">
    <aside className={`sidebar ${navOpen ? 'sidebar-open' : ''}`}><Link href={isPlatformAdmin ? '/admin' : '/portal'} className="sidebar-brand"><Brand inverse /></Link><div className="workspace-switch"><span className="workspace-avatar">{isPlatformAdmin ? 'F' : context.data?.workspace?.name?.slice(0, 1) || 'F'}</span><div><b>{isPlatformAdmin ? 'Fibra Platform' : context.data?.workspace?.name || 'Workspace'}</b><small>{isPlatformAdmin ? 'Platform superadmin' : kind === 'isp' ? 'Internet service provider' : 'Network provider'}</small></div>{!isPlatformAdmin && <ChevronDown size={14} />}</div><div className="side-caption">{isPlatformAdmin ? 'CONTROL' : 'OPERATIONS'}</div><nav className="side-nav">{navItems.map(item => <Link key={item.href} href={item.href} onClick={() => setNavOpen(false)} className={`side-link ${location === item.href ? 'side-link-active' : ''}`}><item.icon size={17} /><span>{item.label}</span>{item.href === '/invoices' && <span className="nav-indicator" />}{item.href === '/orders' && openOrders > 0 && <span className="nav-count">{openOrders}</span>}</Link>)}</nav><div className="sidebar-bottom"><div className="status-card"><div className="status-card-head"><span className="live-pulse" /> {isPlatformAdmin ? 'Platform access active' : 'Network healthy'}</div><p>{isPlatformAdmin ? 'All tenant records are available' : 'All systems are operational'}</p><div className="status-bars"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></div><button className="profile-row" onClick={() => void signOut().then(() => setLocation('/'))} data-testid="button-sign-out"><span className="profile-avatar">{user?.username?.slice(0, 1).toUpperCase() || 'U'}</span><span className="profile-info"><b>{user?.username || 'Your account'}</b><small>{user?.email || ''}</small></span><LogOut size={15} /></button></div></aside>
    {navOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
    <div className="main-frame"><header className="topbar"><button className="mobile-menu" aria-label="Open navigation" onClick={() => setNavOpen(true)}><Menu size={19} /></button><div className="crumb"><span>Fibra</span><span>/</span><b>{title}</b></div><div className="topbar-right"><span className="workspace-pill"><span className="live-pulse" /> Live workspace</span><button className="icon-button" aria-label="Notifications"><Bell size={17} /></button><div className="top-user">{user?.username?.slice(0, 1).toUpperCase() || 'U'}</div></div></header><main className="page-content">{children}</main></div>
  </div>;
}

function WorkspaceGate({ children, title }: { children: ReactNode; title: string }) {
  return <Guard><Shell title={title}>{children}</Shell></Guard>;
}

function PlatformAdminGate() {
  const { isLoaded, isSignedIn } = useAuth();
  const context = useGetWorkspaceContext({ query: { enabled: !!isLoaded && !!isSignedIn, queryKey: getGetWorkspaceContextQueryKey(), retry: false } });
  if (!isLoaded) return <Loading label="Checking your secure session" />;
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  if (context.isLoading) return <Loading label="Checking platform access" />;
  if (context.isError) return <Problem retry={() => void context.refetch()} />;
  if (!context.data?.isSuperadmin) return <Redirect to="/portal" />;
  return <Shell title="Platform administration"><PlatformAdmin /></Shell>;
}

function Onboarding() {
  const { isLoaded, isSignedIn } = useAuth();
  const [, go] = useLocation();
  const context = useGetWorkspaceContext({ query: { enabled: !!isLoaded && !!isSignedIn, queryKey: getGetWorkspaceContextQueryKey(), retry: false } });
  const create = useCreateWorkspace();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'provider' | 'isp'>('provider');
  if (!isLoaded) return <Loading />;
  if (!isSignedIn) return <Redirect to="/" />;
  if (context.isLoading) return <Loading label="Preparing your workspace" />;
  if (context.data?.isSuperadmin) return <Redirect to="/admin" />;
  if (context.data?.workspace && !context.data.needsOnboarding) return <Redirect to="/portal" />;
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate({ data: { name: name.trim(), kind } }, { onSuccess: created => { queryClient.setQueryData(getGetWorkspaceContextQueryKey(), created); void queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); go('/portal'); } }); };
  return <div className="onboarding"><div className="onboard-left"><Link href="/" className="logo-link"><Brand inverse /></Link><div className="onboard-illustration"><div className="orbit orbit-a" /><div className="orbit orbit-b" /><div className="orbit-core"><Cable size={32} /></div><span className="orbit-node node-a" /><span className="orbit-node node-b" /><span className="orbit-node node-c" /><span className="orbit-node node-d" /><div className="orbit-label label-a">ODP / 048</div><div className="orbit-label label-b">14 PORTS LIVE</div></div><div className="onboard-left-copy"><div className="eyebrow">FIRST, SET YOUR CONTEXT</div><h2>One network.<br /><em>One shared picture.</em></h2><p>Choose the workspace that matches the role your team plays in the access network.</p></div><span className="font-mono onboard-version">FIBRA / SETUP 01</span></div><div className="onboard-right"><div className="onboard-progress"><span className="progress-active" /><span /><span /></div><div className="eyebrow">YOUR WORKSPACE</div><h1>Where do you<br />work in the network?</h1><p className="onboard-subtitle">This sets up the tools and views your team needs. You can start operating right away.</p><form onSubmit={submit} className="onboard-form"><Field label="Workspace name" value={name} onChange={setName} placeholder="e.g. Northline Fiber" required testId="input-workspace-name" /><div className="role-picker"><button type="button" className={`role-option ${kind === 'provider' ? 'role-selected' : ''}`} onClick={() => setKind('provider')}><span className="role-icon"><Network size={19} /></span><span><b>Network provider</b><small>Publish access infrastructure and pricing.</small></span><span className="radio-mark">{kind === 'provider' && <i />}</span></button><button type="button" className={`role-option ${kind === 'isp' ? 'role-selected' : ''}`} onClick={() => setKind('isp')}><span className="role-icon"><Globe2 size={19} /></span><span><b>Internet service provider</b><small>Find available ports and manage services.</small></span><span className="radio-mark">{kind === 'isp' && <i />}</span></button></div>{create.isError && <p className="form-error">Workspace could not be created. Check the details and try again.</p>}<Btn type="submit" disabled={create.isPending || name.trim().length < 2} className="full-btn">{create.isPending ? 'Creating workspace…' : 'Create workspace'} <ArrowRight size={16} /></Btn><p className="onboard-note"><ShieldCheck size={14} /> Your team’s network data stays within this workspace.</p></form></div></div>;
}

function Portal() {
  const { data, isLoading, isError, refetch } = useGetDashboard();
  const ctx = useGetWorkspaceContext();
  if (isLoading) return <Loading />;
  if (isError || !data) return <Problem retry={() => void refetch()} />;
  const isProvider = data.workspace.kind === 'provider';
  const tiles = [
    { label: isProvider ? 'ODPs published' : 'ODPs in marketplace', value: data.totalOdps, icon: Network, note: isProvider ? 'Across active demarcations' : 'Across provider networks' },
    { label: 'Ports available', value: data.availablePorts, icon: Signal, note: `${data.totalPorts} ${isProvider ? 'total network capacity' : 'available marketplace ports'}` },
    { label: 'Active subscriptions', value: data.activeSubscriptions, icon: Cable, note: 'Currently in service' },
    { label: isProvider ? 'Monthly revenue' : 'Unpaid invoices', value: isProvider ? money(data.monthlyRevenue) : data.unpaidInvoices, icon: isProvider ? CircleDollarSign : CreditCard, note: isProvider ? 'Recurring service value' : `${data.upcomingInvoices} upcoming this period` },
  ];
  return <><SectionTitle eyebrow="NETWORK OVERVIEW" title={`Good ${new Date().getHours() < 12 ? 'morning' : 'afternoon'}, ${data.workspace.name}.`} detail="Here’s the current shape of your network." right={<span className="date-chip"><Clock3 size={14} /> Updated just now</span>} />
    <div className="metrics-grid">{tiles.map((tile, i) => <article className={`metric-card reveal metric-${i}`} key={tile.label}><div className="metric-top"><span>{tile.label}</span><tile.icon size={17} /></div><strong>{tile.value}</strong><small>{tile.note}</small><div className="metric-spark">{[26, 43, 34, 57, 42, 69, 51, 77, 63, 88, 73, 100].map((h, n) => <i key={n} style={{ height: `${h}%` }} />)}</div></article>)}</div>
    <div className="portal-columns"><section className="panel activity-panel"><div className="panel-head"><div><div className="eyebrow">THE LATEST</div><h2>Network activity</h2></div><Activity size={18} /></div>{data.recentActivity.length ? <div className="activity-list">{data.recentActivity.map((item, i) => <article className="activity-row" key={item.id} data-testid={`activity-item-${item.id}`}><span className={`activity-mark activity-mark-${i % 3}`}><Signal size={14} /></span><div><b>{item.title}</b><p>{item.detail}</p></div><time>{date(item.createdAt)}</time></article>)}</div> : <Empty title="A quiet network" description="Recent workspace activity will appear here." />}</section>
      <section className="panel quick-panel"><div className="panel-head"><div><div className="eyebrow">SHORTCUTS</div><h2>Move something forward</h2></div><ArrowUpRight size={18} /></div><div className="shortcut-list">{(isProvider ? [{ href: '/provider/inventory', icon: Plus, label: 'Add network capacity', detail: 'Publish an ODP or demarcation' }, { href: '/provider/inventory', icon: CircleDollarSign, label: 'Review price rules', detail: 'Keep recurring prices current' }, { href: '/subscriptions', icon: Cable, label: 'View service lifecycle', detail: 'See active and cancelled services' }] : [{ href: '/marketplace', icon: Search, label: 'Find available ports', detail: 'Browse live provider capacity' }, { href: '/subscriptions', icon: Cable, label: 'Manage subscriptions', detail: 'Review service status and dates' }, { href: '/invoices', icon: FileText, label: 'Review billing', detail: 'Track due dates and reminders' }]).map(x => <Link key={x.label} href={x.href} className="shortcut"><span><x.icon size={17} /></span><div><b>{x.label}</b><small>{x.detail}</small></div><ArrowRight size={15} /></Link>)}</div><div className="secure-note"><ShieldCheck size={15} /><span>Workspace role: <b>{ctx.data?.role || data.workspace.kind}</b></span></div></section></div>
    <section className="network-ribbon"><div className="ribbon-icon"><Sparkles size={18} /></div><div><b>Capacity and commercial terms stay in sync.</b><p>Changes made here flow through the same shared network record.</p></div><span className="font-mono">FIBRA / TRUSTED DATA</span></section>
  </>;
}

function Marketplace() {
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [price, setPrice] = useState('');
  const [selectedPortByOdp, setSelectedPortByOdp] = useState<Record<string, string>>({});
  const filters = useMemo(() => ({ q: q || undefined, city: city || undefined, maxPrice: price ? Number(price) : undefined }), [q, city, price]);
  const inventory = useListMarketplaceInventory(filters);
  const qc = useQueryClient();
  const [, setLocation] = useLocation();
  const [reservingPort, setReservingPort] = useState('');
  const [reserveError, setReserveError] = useState('');
  const mapPoints = useMemo<MapPoint[]>(() => (inventory.data ?? [])
    .filter(odp => odp.latitude != null && odp.longitude != null)
    .map(odp => ({
      id: odp.id,
      lat: odp.latitude as number,
      lng: odp.longitude as number,
      title: odp.name,
      subtitle: `${odp.code} · ${odp.city}`,
      providerName: odp.providerName,
      availablePorts: odp.availablePorts,
      totalPorts: odp.capacity,
      status: odp.status,
      price: odp.effectivePrice ?? null,
      currency: odp.currency,
    })), [inventory.data]);
  const reserve = async (portId: string) => {
    setReservingPort(portId);
    setReserveError('');
    try {
      await reserveOrder(portId);
      void qc.invalidateQueries({ queryKey: getListMarketplaceInventoryQueryKey() });
      void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
      void qc.invalidateQueries({ queryKey: ['orders'] });
      setLocation('/orders');
    } catch (error) {
      setReserveError(error instanceof Error ? error.message : 'Could not reserve this port.');
    } finally {
      setReservingPort('');
    }
  };
  const renderMarketplacePopup = (id: string) => {
    const odp = inventory.data?.find(item => item.id === id);
    if (!odp) return null;
    const port = odp.ports.find(item => item.id === selectedPortByOdp[odp.id]) ?? odp.ports[0];
    const pending = reservingPort === port?.id;
    return <div className="map-subscribe-popup" onClick={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()}>
      <div className="map-subscribe-head"><strong>{odp.name}</strong><Status value={odp.status} /></div>
      <span className="map-popup-provider"><i style={{ background: providerColor(odp.providerName) }} />{odp.providerName}</span>
      <span className="map-subscribe-meta font-mono">{odp.code} · {odp.city}</span>
      <span className="map-subscribe-meta">{odp.availablePorts} of {odp.capacity} ports available</span>
      <label className="map-subscribe-field"><span>Choose a port</span><select aria-label={`Choose a port at ${odp.name}`} value={port?.id ?? ''} onChange={event => setSelectedPortByOdp(current => ({ ...current, [odp.id]: event.target.value }))}>{odp.ports.map(option => <option key={option.id} value={option.id}>Port {String(option.portNumber).padStart(2, '0')} · {money(option.effectivePrice, option.currency)}</option>)}</select></label>
      <div className="map-subscribe-price"><b>{money(port?.effectivePrice, port?.currency ?? odp.currency)}</b><small> / month · {port?.effectivePriceScope ? `price by ${port.effectivePriceScope}` : 'price not listed'}</small></div>
      <button type="button" className="map-subscribe-action" disabled={!port || port.effectivePrice == null || reservingPort !== ''} onClick={() => port && void reserve(port.id)}>{pending ? 'Reserving…' : 'Reserve port'}</button>
    </div>;
  };
  return <><SectionTitle eyebrow="PROVIDER NETWORKS" title="Find your next port." detail="Search live FTTH availability across the marketplace." right={<span className="count-chip"><span className="live-pulse" /> Live inventory</span>} />
    <section className="search-panel"><div className="search-heading"><div><SlidersHorizontal size={17} /><b>Find capacity</b></div><span>Updated with provider listings</span></div><div className="search-fields"><label className="search-input"><Search size={17} /><input data-testid="input-marketplace-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search ODP, provider or area" /></label><Field label="City" value={city} onChange={setCity} placeholder="Any city" testId="input-marketplace-city" /><Field label="Max monthly price" type="number" min="0" step="0.01" value={price} onChange={setPrice} placeholder="No limit" testId="input-max-price" /><button className="filter-button" onClick={() => { setQ(''); setCity(''); setPrice(''); }}><X size={15} /> Clear</button></div></section>
    {!inventory.isLoading && !inventory.isError && inventory.data?.length ? <section className="market-map-panel">
      <div className="map-panel-head"><b>ODP coverage map</b><span>{mapPoints.length} mapped of {inventory.data.length} products · click a pin to view ports</span></div>
      <FiberMap points={mapPoints} renderPopup={renderMarketplacePopup} colorMode="availability" height={500} emptyLabel="No ODPs with coordinates yet. Providers need to set map locations." />
      <CapacityLegend />
    </section> : null}
    {inventory.isLoading ? <Loading label="Searching provider inventory" /> : inventory.isError ? <Problem retry={() => void inventory.refetch()} /> : !inventory.data?.length ? <Empty title="No matching capacity yet" description="Try a wider location or price range. New provider inventory appears here as it’s published." /> : <><div className="result-meta"><span><b>{inventory.data.length}</b> network {inventory.data.length === 1 ? 'match' : 'matches'}</span><span><Filter size={14} /> Availability checked live</span></div><div className="market-grid">{inventory.data.map(odp => {
      const selectedPort = odp.ports.find(port => port.id === selectedPortByOdp[odp.id]) ?? odp.ports[0];
      return <article key={odp.id} className="market-card" data-testid={`card-marketplace-${odp.id}`}><div className="market-card-top"><span className="provider-token"><Network size={18} /></span><Status value={odp.status} /></div><div className="market-provider">{odp.providerName}</div><h2>{odp.name}</h2><div className="market-code font-mono">{odp.code}</div><div className="market-location"><MapPin size={14} />{odp.city}{odp.address ? ` · ${odp.address}` : ''}{odp.latitude != null && odp.longitude != null && <a className="map-link" href={`https://www.google.com/maps?q=${odp.latitude},${odp.longitude}`} target="_blank" rel="noreferrer">Map <ArrowUpRight size={12} /></a>}</div><div className="market-availability"><div><strong>{odp.availablePorts}</strong><span>available</span></div><div className="capacity-bar"><i style={{ width: `${odp.capacity ? Math.max(4, odp.availablePorts / odp.capacity * 100) : 0}%` }} /></div><small>of {odp.capacity} ports</small></div>{odp.groupNames?.length > 0 && <div className="market-groups">{odp.groupNames.map(group => <span key={group}>{group}</span>)}</div>}<div className="market-card-foot"><div className="market-price"><span>Choose a port</span><select aria-label={`Choose a port at ${odp.name}`} value={selectedPort?.id ?? ''} onChange={e => setSelectedPortByOdp(current => ({ ...current, [odp.id]: e.target.value }))}>{odp.ports.map(port => <option key={port.id} value={port.id}>Port {String(port.portNumber).padStart(2, '0')} · {money(port.effectivePrice, port.currency)}</option>)}</select><b>{money(selectedPort?.effectivePrice, selectedPort?.currency ?? odp.currency)}</b><small>{selectedPort?.effectivePriceScope ? `Price by ${selectedPort.effectivePriceScope}` : 'Provider price not listed'}</small></div><Btn disabled={!selectedPort || selectedPort.effectivePrice == null || reservingPort !== ''} onClick={() => selectedPort && void reserve(selectedPort.id)} className="subscribe-btn" testId={`button-reserve-${odp.id}`}>{reservingPort === selectedPort?.id ? 'Reserving…' : 'Reserve'} <ArrowRight size={14} /></Btn></div></article>;
    })}</div></>}
    {reserveError && <div className="toast-inline">{reserveError}</div>}
  </>;
}

function ProviderInventory() {
  const inventory = useGetProviderInventory();
  const workspaceContext = useGetWorkspaceContext();
  const qc = useQueryClient();
  const demarc = useCreateDemarcation();
  const createOdp = useCreateOdp();
  const updateOdp = useUpdateOdp();
  const createGroup = useCreateOdpGroup();
  const priceRule = useSetPriceRule();
  const [tab, setTab] = useState<'odps' | 'demarcations' | 'groups' | 'prices' | 'map'>('odps');
  const [form, setForm] = useState<'demarc' | 'odp' | 'group' | 'price' | null>(null);
  const [priceScope, setPriceScope] = useState<'group' | 'odp' | 'port'>('group');
  const [notice, setNotice] = useState('');
  const [capacityDraft, setCapacityDraft] = useState<Record<string, string>>({});
  const [odpLocation, setOdpLocation] = useState<PickedLocation | null>(null);
  const [locationError, setLocationError] = useState('');
  const [locationEdit, setLocationEdit] = useState<{ id: string; name: string; city: string; address: string; point: PickedLocation | null } | null>(null);
  const [focusedOdp, setFocusedOdp] = useState('');
  const providerName = workspaceContext.data?.workspace?.name ?? 'Your network';
  const providerMapPoints = useMemo<MapPoint[]>(() => (inventory.data?.odps ?? [])
    .filter(odp => odp.latitude != null && odp.longitude != null)
    .map(odp => ({
      id: odp.id,
      lat: odp.latitude as number,
      lng: odp.longitude as number,
      title: odp.name,
      subtitle: `${odp.code} · ${odp.city}`,
      providerName,
      availablePorts: odp.availablePorts,
      totalPorts: odp.capacity,
      status: odp.status,
      price: odp.ports[0]?.effectivePrice ?? null,
      currency: odp.ports[0]?.currency ?? 'IDR',
    })), [inventory.data, providerName]);
  const openForm = (next: 'demarc' | 'odp' | 'group' | 'price') => {
    if (next === 'odp') {
      setOdpLocation(null);
      setLocationError('');
    }
    setForm(next);
  };
  const done = () => { setForm(null); setNotice('Saved to provider inventory'); window.setTimeout(() => setNotice(''), 2800); void qc.invalidateQueries({ queryKey: getGetProviderInventoryQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getListMarketplaceInventoryQueryKey() }); };
  const save = (fn: { mutate: (v: never, options?: { onSuccess?: () => void }) => void }, data: object) => fn.mutate({ data } as never, { onSuccess: done });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget);
    if (form === 'demarc') save(demarc as never, { name: String(d.get('name')), code: String(d.get('code')), city: String(d.get('city')), address: String(d.get('address') || ''), latitude: d.get('latitude') ? Number(d.get('latitude')) : undefined, longitude: d.get('longitude') ? Number(d.get('longitude')) : undefined });
    if (form === 'odp') {
      if (!odpLocation) { setLocationError('Click the map to set the ODP location.'); return; }
      save(createOdp as never, { name: String(d.get('name')), code: String(d.get('code')), demarcationId: String(d.get('demarcationId')), city: String(d.get('city')), address: String(d.get('address') || ''), latitude: odpLocation.lat, longitude: odpLocation.lng, capacity: Number(d.get('capacity')) });
    }
    if (form === 'group') save(createGroup as never, { name: String(d.get('name')), description: String(d.get('description') || ''), demarcationIds: d.getAll('demarcationIds').map(String), odpIds: d.getAll('odpIds').map(String) });
    if (form === 'price') save(priceRule as never, { scope: String(d.get('scope')), targetId: String(d.get('targetId')), monthlyPrice: Number(d.get('monthlyPrice')), currency: String(d.get('currency')) });
  };
  const submitLocation = (e: FormEvent) => {
    e.preventDefault();
    if (!locationEdit) return;
    if (!locationEdit.point) { setLocationError('Click the map to set the ODP location.'); return; }
    updateOdp.mutate({ id: locationEdit.id, data: { city: locationEdit.city, address: locationEdit.address, latitude: locationEdit.point.lat, longitude: locationEdit.point.lng } }, { onSuccess: () => { setLocationEdit(null); setLocationError(''); done(); } });
  };
  const tabs = [{ id: 'odps', label: 'ODPs', count: inventory.data?.odps.length }, { id: 'map', label: 'Coverage map' }, { id: 'demarcations', label: 'Demarcations', count: inventory.data?.demarcations.length }, { id: 'groups', label: 'Groups', count: inventory.data?.groups.length }, { id: 'prices', label: 'Price rules' }];
  return <><SectionTitle eyebrow="PROVIDER OPERATIONS" title="Network inventory." detail="Manage your handoff points, capacity and recurring prices." right={<Btn onClick={() => openForm(tab === 'demarcations' ? 'demarc' : tab === 'groups' ? 'group' : tab === 'prices' ? 'price' : 'odp')}><Plus size={16} /> Add {tab === 'demarcations' ? 'demarcation' : tab === 'groups' ? 'group' : tab === 'prices' ? 'price rule' : 'ODP'}</Btn>} />
    <div className="inventory-summary"><div><span className="summary-icon"><Network size={17} /></span><div><small>Published ODPs</small><b>{inventory.data?.odps.length ?? '—'}</b></div></div><div><span className="summary-icon"><MapPin size={17} /></span><div><small>Demarcations</small><b>{inventory.data?.demarcations.length ?? '—'}</b></div></div><div><span className="summary-icon"><Layers3 size={17} /></span><div><small>ODP groups</small><b>{inventory.data?.groups.length ?? '—'}</b></div></div><div className="summary-status"><span className="live-pulse" /> Inventory synced</div></div>
    <div className="tab-row">{tabs.map(t => <button key={t.id} onClick={() => setTab(t.id as typeof tab)} className={`tab-button ${tab === t.id ? 'tab-active' : ''}`}>{t.label}{t.count !== undefined && <span>{t.count}</span>}</button>)}</div>
    {inventory.isLoading ? <Loading label="Loading your published network" /> : inventory.isError ? <Problem retry={() => void inventory.refetch()} /> : <div className="panel inventory-panel">
      {tab === 'odps' && (inventory.data?.odps.length ? <div className="table-wrap"><table><thead><tr><th>ODP / CODE</th><th>LOCATION</th><th>DEMARCATION</th><th>PORTS</th><th>STATUS</th><th>CAPACITY / STATUS</th></tr></thead><tbody>{inventory.data.odps.map(o => <tr key={o.id} data-testid={`row-odp-${o.id}`}><td><b>{o.name}</b><small className="table-sub font-mono">{o.code}</small></td><td>{o.city}<small className="table-sub">{o.address || 'Address not set'}</small></td><td>{inventory.data?.demarcations.find(d => d.id === o.demarcationId)?.name || '—'}</td><td><div className="port-cell"><b>{o.availablePorts}</b><span>/ {o.capacity} open</span><div className="capacity-bar"><i style={{ width: `${o.capacity ? Math.max(4, o.availablePorts / o.capacity * 100) : 0}%` }} /></div></div></td><td><Status value={o.status} /></td><td><div className="inventory-edit"><div className="capacity-edit"><input aria-label={`Capacity for ${o.name}`} data-testid={`input-capacity-${o.id}`} type="number" min={Math.max(1, o.capacity - o.availablePorts)} max="512" value={capacityDraft[o.id] ?? String(o.capacity)} onChange={e => setCapacityDraft(current => ({ ...current, [o.id]: e.target.value }))} /><button disabled={updateOdp.isPending || Number(capacityDraft[o.id] ?? o.capacity) === o.capacity} onClick={() => updateOdp.mutate({ id: o.id, data: { capacity: Number(capacityDraft[o.id] ?? o.capacity) } }, { onSuccess: () => { setCapacityDraft(current => ({ ...current, [o.id]: String(Number(capacityDraft[o.id] ?? o.capacity)) })); done(); } })}>Save</button></div><select className="table-select" aria-label={`Update ${o.name} status`} value={o.status} disabled={updateOdp.isPending} onChange={e => updateOdp.mutate({ id: o.id, data: { status: e.target.value as 'active' | 'maintenance' | 'offline' } }, { onSuccess: done })}><option value="active">Active</option><option value="maintenance">Maintenance</option><option value="offline">Offline</option></select><button type="button" className="table-link" onClick={() => { setLocationError(''); setLocationEdit({ id: o.id, name: o.name, city: o.city, address: o.address ?? '', point: o.latitude != null && o.longitude != null ? { lat: o.latitude, lng: o.longitude } : null }); }}>Map location</button></div></td></tr>)}</tbody></table></div> : <Empty title="No ODPs published" description="Add your first optical distribution point to make capacity discoverable." action={<Btn onClick={() => openForm('odp')}><Plus size={15} /> Add ODP</Btn>} />)}
      {tab === 'map' && <div className="inventory-map-wrap"><div className="map-panel-head"><b>Your ODP coverage</b><span>{providerMapPoints.length} mapped of {inventory.data?.odps.length ?? 0} ODPs</span></div><FiberMap points={providerMapPoints} selectedId={focusedOdp} onSelect={setFocusedOdp} height={460} emptyLabel="No ODPs with coordinates yet. Add an ODP and pick its location on the map." /><MapLegend providers={[providerName]} /></div>}
      {tab === 'demarcations' && (inventory.data?.demarcations.length ? <div className="demarc-grid">{inventory.data.demarcations.map(x => <article key={x.id} className="demarc-card"><div className="demarc-card-icon"><MapPin size={18} /></div><div className="eyebrow">{x.code}</div><h3>{x.name}</h3><p>{x.city}{x.address ? ` · ${x.address}` : ''}</p><span>{inventory.data?.odps.filter(o => o.demarcationId === x.id).length || 0} ODPs connected</span></article>)}</div> : <Empty title="No demarcation points" description="Create a handoff point to organize ODPs by network location." action={<Btn onClick={() => openForm('demarc')}><Plus size={15} /> Add demarcation</Btn>} />)}
      {tab === 'groups' && (inventory.data?.groups.length ? <div className="groups-list">{inventory.data.groups.map(g => <article key={g.id} className="group-row"><span className="group-glyph"><Layers3 size={18} /></span><div className="group-main"><b>{g.name}</b><p>{g.description || 'No description'} · {g.odpIds.length} ODPs</p></div><span className="group-locations">{g.demarcationIds.length} demarcations</span><b>{money(g.monthlyPrice, g.currency || 'IDR')}</b></article>)}</div> : <Empty title="No ODP groups" description="Group network points to organize coverage and apply shared prices." action={<Btn onClick={() => openForm('group')}><Plus size={15} /> Create group</Btn>} />)}
      {tab === 'prices' && <div className="price-content"><div className="price-intro"><div className="price-icon"><CircleDollarSign size={21} /></div><div><h3>Recurring price rules</h3><p>Set group, ODP or particular-port prices. ISPs see the highest-priority effective price for each port.</p></div><Btn variant="outline" onClick={() => openForm('price')}><Plus size={15} /> Add rule</Btn></div>{inventory.data?.groups.filter(g => g.monthlyPrice != null).map(g => <div className="price-row" key={`g-${g.id}`}><span className="price-scope">GROUP</span><b>{g.name}</b><span>{g.odpIds.length} ODPs</span><strong>{money(g.monthlyPrice, g.currency || 'IDR')}<small> / month</small></strong></div>)}{inventory.data?.odps.flatMap(o => { const odpRule = o.ports.find(p => p.effectivePriceScope === 'odp'); const portRules = o.ports.filter(p => p.effectivePriceScope === 'port'); return [...(odpRule ? [<div className="price-row" key={`odp-${o.id}`}><span className="price-scope">ODP</span><b>{o.name}</b><span>{o.capacity} ports</span><strong>{money(odpRule.effectivePrice, odpRule.currency || 'IDR')}<small> / month</small></strong></div>] : []), ...portRules.map(p => <div className="price-row" key={`port-${p.id}`}><span className="price-scope">PORT</span><b>{o.name} · Port {String(p.portNumber).padStart(2, '0')}</b><span>Individual override</span><strong>{money(p.effectivePrice, p.currency || 'IDR')}<small> / month</small></strong></div>)]; })}{!inventory.data?.groups.some(g => g.monthlyPrice != null) && !inventory.data?.odps.some(o => o.ports.some(p => p.effectivePriceScope === 'odp' || p.effectivePriceScope === 'port')) && <Empty title="Price it clearly" description="Create group and ODP price rules so ISPs can see recurring costs before subscribing." />}</div>}
    </div>}
    {form && <div className="modal-backdrop" onClick={() => setForm(null)}><div className="form-modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">PROVIDER INVENTORY</div><h2>{form === 'demarc' ? 'New demarcation' : form === 'odp' ? 'Publish an ODP' : form === 'group' ? 'Create an ODP group' : 'Set recurring price'}</h2></div><button className="icon-button" aria-label="Close form" onClick={() => setForm(null)}><X size={17} /></button></div><form onSubmit={submit} className="modal-form">
       {form === 'demarc' && <><label className="field"><span>Name</span><input name="name" required placeholder="e.g. Mission Central" /></label><label className="field"><span>Code</span><input name="code" required placeholder="e.g. DEM-SF-01" /></label><label className="field"><span>City</span><input name="city" required placeholder="Jakarta Selatan" /></label><label className="field"><span>Address</span><input name="address" placeholder="Street address" /></label><label className="field"><span>Latitude</span><input name="latitude" type="number" step="any" placeholder="-6.2608" /></label><label className="field"><span>Longitude</span><input name="longitude" type="number" step="any" placeholder="106.8132" /></label></>}
       {form === 'odp' && <><label className="field"><span>ODP name</span><input name="name" required placeholder="e.g. Kemang / 018" /></label><label className="field"><span>ODP code</span><input name="code" required placeholder="e.g. ODP-KMG-018" /></label><label className="field"><span>Demarcation point</span><select name="demarcationId" required defaultValue=""><option value="" disabled>Select a demarcation</option>{inventory.data?.demarcations.map(d => <option value={d.id} key={d.id}>{d.name} · {d.city}</option>)}</select></label><label className="field"><span>City</span><input name="city" required placeholder="Jakarta Selatan" /></label><label className="field"><span>Address</span><input name="address" placeholder="Street address" /></label><div className="field"><span>ODP location</span><LocationPicker value={odpLocation} onChange={setOdpLocation} height={260} />{locationError && <p className="form-error">{locationError}</p>}</div><label className="field"><span>Port capacity</span><input name="capacity" type="number" min="1" max="512" required placeholder="16" /></label></>}
      {form === 'group' && <><label className="field"><span>Group name</span><input name="name" required placeholder="e.g. Mission District" /></label><label className="field"><span>Description</span><input name="description" placeholder="Coverage area or service notes" /></label><fieldset className="checkbox-group"><legend>Include demarcations</legend>{inventory.data?.demarcations.map(d => <label key={d.id}><input type="checkbox" name="demarcationIds" value={d.id} /> {d.name} · {d.city}</label>)}</fieldset><fieldset className="checkbox-group"><legend>Include ODPs</legend>{inventory.data?.odps.map(o => <label key={o.id}><input type="checkbox" name="odpIds" value={o.id} /> {o.name} · {o.city}</label>)}</fieldset></>}
       {form === 'price' && <><label className="field"><span>Price scope</span><select name="scope" value={priceScope} onChange={e => setPriceScope(e.target.value as typeof priceScope)}><option value="group">Group</option><option value="odp">ODP</option><option value="port">Particular port</option></select></label><label className="field"><span>Target</span><select key={priceScope} name="targetId" required defaultValue=""><option value="" disabled>Select a target</option>{priceScope === 'group' && <optgroup label="Groups">{inventory.data?.groups.map(g => <option value={g.id} key={`g-${g.id}`}>{g.name}</option>)}</optgroup>}{priceScope === 'odp' && <optgroup label="ODPs">{inventory.data?.odps.map(o => <option value={o.id} key={`o-${o.id}`}>{o.name}</option>)}</optgroup>}{priceScope === 'port' && <optgroup label="Ports">{inventory.data?.odps.flatMap(o => o.ports.map(p => <option value={p.id} key={p.id}>{o.name} · Port {String(p.portNumber).padStart(2, '0')}</option>))}</optgroup>}</select></label><label className="field"><span>Monthly price (IDR)</span><input name="monthlyPrice" type="number" min="0" step="1" required placeholder="275000" /></label><input type="hidden" name="currency" value="IDR" /></>}
      {(demarc.isError || createOdp.isError || createGroup.isError || priceRule.isError) && <p className="form-error">Could not save this change. Review the fields and try again.</p>}<div className="modal-actions"><Btn variant="outline" onClick={() => setForm(null)}>Cancel</Btn><Btn type="submit" disabled={demarc.isPending || createOdp.isPending || createGroup.isPending || priceRule.isPending}>{demarc.isPending || createOdp.isPending || createGroup.isPending || priceRule.isPending ? 'Saving…' : 'Save changes'} <Check size={15} /></Btn></div>
      </form></div></div>}
    {locationEdit && <div className="modal-backdrop" onClick={() => setLocationEdit(null)}><div className="form-modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">ODP LOCATION</div><h2>{locationEdit.name}</h2></div><button className="icon-button" aria-label="Close location editor" onClick={() => setLocationEdit(null)}><X size={17} /></button></div><form onSubmit={submitLocation} className="modal-form">
      <label className="field"><span>City</span><input required value={locationEdit.city} onChange={e => setLocationEdit(current => current ? { ...current, city: e.target.value } : current)} /></label>
      <label className="field"><span>Address</span><input value={locationEdit.address} onChange={e => setLocationEdit(current => current ? { ...current, address: e.target.value } : current)} /></label>
      <div className="field"><span>Location</span><LocationPicker value={locationEdit.point} onChange={point => setLocationEdit(current => current ? { ...current, point } : current)} height={280} />{locationError && <p className="form-error">{locationError}</p>}</div>
      <div className="modal-actions"><Btn variant="outline" onClick={() => setLocationEdit(null)}>Cancel</Btn><Btn type="submit" disabled={updateOdp.isPending}>{updateOdp.isPending ? 'Saving…' : 'Save location'} <Check size={15} /></Btn></div>
    </form></div></div>}
    {notice && <div className="success-toast"><Check size={15} /> {notice}</div>}
  </>;
}

function Subscriptions() {
  const workspace = useGetWorkspaceContext();
  const list = useListSubscriptions({ query: { refetchInterval: 20000, queryKey: getListSubscriptionsQueryKey() } });
  const update = useUpdateSubscription();
  const qc = useQueryClient();
  const [show, setShow] = useState<'all' | 'active' | 'cancelled'>('all');
  const isProvider = workspace.data?.workspace?.kind === 'provider';
  const subscriptions = list.data || [];
  const visible = subscriptions.filter(s => show === 'all' || s.status === show);
  const activeCount = subscriptions.filter(s => s.status === 'active').length;
  const noun = isProvider ? 'circuits' : 'services';
  const setStatus = (id: string, status: 'active' | 'cancelled') => update.mutate({ id, data: { status } }, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getListSubscriptionsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getListInvoicesQueryKey() }); } });
  return <><SectionTitle eyebrow="SERVICE LIFECYCLE" title={isProvider ? 'Circuits.' : 'Subscriptions.'} detail={isProvider ? 'Active wholesale circuits from accepted ISP orders.' : 'Track active services, monthly commitments and billing dates.'} right={<span className="count-chip">{activeCount} active {noun}</span>} />
    <div className="lifecycle-strip"><div><span className="lifecycle-number">{subscriptions.length.toString().padStart(2, '0')}</span><span>total {noun}</span></div><div className="lifecycle-sep" /><div><span className="lifecycle-number">{activeCount.toString().padStart(2, '0')}</span><span>in service</span></div><div className="lifecycle-sep" /><div className="lifecycle-aside"><ShieldCheck size={17} /><span>{isProvider ? 'Circuits refresh automatically every 20 seconds.' : 'Every change is recorded against its service.'}</span></div></div>
    <div className="list-toolbar"><div className="tab-row compact-tabs">{(['all', 'active', 'cancelled'] as const).map(s => <button key={s} onClick={() => setShow(s)} className={`tab-button ${show === s ? 'tab-active' : ''}`}>{s === 'all' ? (isProvider ? 'All circuits' : 'All services') : s === 'active' ? 'Active' : 'Cancelled'}</button>)}</div><span><Clock3 size={14} /> {isProvider ? 'Auto-refreshing circuit list' : 'Billing dates in local time'}</span></div>
     {list.isLoading ? <Loading label={isProvider ? 'Loading circuits' : 'Loading subscriptions'} /> : list.isError ? <Problem retry={() => void list.refetch()} /> : !visible.length ? <Empty title={isProvider ? 'No circuits yet' : 'No services in this view'} description={show === 'all' ? (isProvider ? 'Accepted ISP orders appear here once handover is complete.' : 'Subscriptions appear here after you secure a port from the marketplace.') : `There are no ${show} ${noun} right now.`} action={show === 'all' ? (isProvider ? <Link href="/orders" className="btn btn-primary">View orders <ArrowRight size={15} /></Link> : <Link href="/marketplace" className="btn btn-primary">Explore marketplace <ArrowRight size={15} /></Link>) : undefined} /> : <div className="panel table-panel"><div className="table-wrap"><table><thead><tr>{isProvider ? <><th>CUSTOMER</th><th>ODP</th><th>PORT</th><th>MONTHLY</th><th>STARTED</th><th>NEXT BILLING</th><th>STATUS</th></> : <><th>SERVICE</th><th>PROVIDER</th><th>PORT</th><th>MONTHLY</th><th>STARTED</th><th>NEXT BILLING</th><th>STATUS</th><th /></>}</tr></thead><tbody>{visible.map(s => <tr key={s.id} data-testid={`row-subscription-${s.id}`}>{isProvider ? <><td><b>{s.ispName || 'ISP'}</b><small className="table-sub">Customer</small></td><td><b>{s.odpName}</b><small className="table-sub">{s.odpId}</small></td></> : <><td><b>{s.odpName}</b><small className="table-sub">{s.odpId}</small></td><td>{s.providerName}</td></>}<td><span className="font-mono">P-{String(s.portNumber).padStart(2, '0')}</span></td><td><b>{money(s.monthlyPrice, s.currency)}</b><small className="table-sub">recurring</small></td><td>{date(s.startDate)}</td><td>{date(s.nextBillingDate)}</td><td><Status value={s.status} /></td>{!isProvider && <td>{s.status === 'active' ? <button className="text-action" disabled={update.isPending} onClick={() => { if (window.confirm(`Cancel service for ${s.odpName}?`)) setStatus(s.id, 'cancelled'); }}>Cancel</button> : <span className="invoice-settled">Released</span>}</td>}</tr>)}</tbody></table></div></div>}
    {update.isError && <div className="toast-inline">The service status could not be updated. Please try again.</div>}
  </>;
}

function Invoices() {
  const list = useListInvoices();
  const reminder = useCreateInvoiceReminder();
  const markPaid = useUpdateInvoice();
  const workspace = useGetWorkspaceContext();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('all');
  const invoices = list.data || [];
  const visible = invoices.filter(i => filter === 'all' || i.status === filter);
  const outstandingByCurrency = invoices.filter(i => i.status === 'unpaid' || i.status === 'overdue').reduce<Record<string, number>>((sum, i) => ({ ...sum, [i.currency]: (sum[i.currency] || 0) + i.amount }), {});
  const outstanding = Object.entries(outstandingByCurrency);
  const now = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const dueSoon = invoices.filter(i => (i.status === 'unpaid' || i.status === 'overdue') && i.dueDate >= now && i.dueDate <= nextWeek).length;
  const isProvider = workspace.data?.workspace?.kind === 'provider';
  const refreshBilling = () => { void qc.invalidateQueries({ queryKey: getListInvoicesQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
  const logReminder = (id: string) => reminder.mutate({ id, data: {} }, { onSuccess: refreshBilling });
  const confirmPaid = (id: string) => markPaid.mutate({ id, data: { status: 'paid' } }, { onSuccess: refreshBilling });
  return <><SectionTitle eyebrow="BILLING OPERATIONS" title="Invoices." detail="Track billing dates and log reminders. Reminder records do not send email or SMS." right={<span className="date-chip"><CreditCard size={14} /> Recurring services</span>} />
    <div className="invoice-hero"><div className="invoice-total"><span>Outstanding balance</span><strong className="invoice-total-values">{outstanding.length ? outstanding.map(([currency, amount]) => <span key={currency}>{money(amount, currency)}</span>) : money(0)}</strong><small>Across {invoices.filter(i => i.status === 'unpaid' || i.status === 'overdue').length} unpaid invoices</small></div><div className="invoice-kpi"><small>Due soon</small><b>{dueSoon}</b><span>Awaiting payment</span></div><div className="invoice-kpi"><small>Overdue</small><b>{invoices.filter(i => i.status === 'overdue').length}</b><span>Needs follow-up</span></div><div className="invoice-orbit"><div className="orbit-ring-inner" /><FileText size={26} /></div></div>
    <div className="list-toolbar"><div className="tab-row compact-tabs">{['all', 'unpaid', 'overdue', 'paid', 'draft'].map(s => <button key={s} onClick={() => setFilter(s)} className={`tab-button ${filter === s ? 'tab-active' : ''}`}>{s[0].toUpperCase() + s.slice(1)}</button>)}</div><span><FileText size={14} /> {invoices.length} billing records</span></div>
    {list.isLoading ? <Loading label="Loading billing records" /> : list.isError ? <Problem retry={() => void list.refetch()} /> : !visible.length ? <Empty title="No invoices in this view" description="Invoices will appear here as your subscriptions enter their billing cycles." /> : <div className="invoice-list">{visible.map(i => <article key={i.id} className="invoice-card" data-testid={`card-invoice-${i.id}`}><div className="invoice-card-main"><div className="invoice-doc"><FileText size={18} /></div><div className="invoice-service"><div className="font-mono">{i.invoiceNumber}</div><b>{i.serviceLabel}</b><small>Billing period · {date(i.billingStart)} – {date(i.billingEnd)}</small></div><div className="invoice-due"><small>Due date</small><b>{date(i.dueDate)}</b></div><div className="invoice-amount"><small>Amount due</small><b>{money(i.amount, i.currency)}</b></div><Status value={i.status} /><div className="invoice-actions">{i.status === 'unpaid' || i.status === 'overdue' ? <>{isProvider && <Btn variant="outline" className="remind-btn" disabled={reminder.isPending} onClick={() => logReminder(i.id)}><Bell size={14} /> Log reminder</Btn>}{isProvider && <button className="text-action" disabled={markPaid.isPending} onClick={() => confirmPaid(i.id)}>Confirm paid</button>}</> : <span className="invoice-settled">{i.status === 'paid' ? <><Check size={14} /> Settled</> : '—'}</span>}</div></div>{i.reminders.length > 0 && <div className="reminder-history"><span><Bell size={13} /> Reminder history</span>{i.reminders.map(r => <span key={r.id} className="reminder-item">{date(r.sentAt)}{r.note ? ` · ${r.note}` : ''}</span>)}</div>}</article>)}</div>}
    {(reminder.isError || markPaid.isError) && <div className="toast-inline">The invoice update could not be saved. Try again in a moment.</div>}
  </>;
}

function HomeRoute() { return <Home />; }
function AppRoutes() {
  return <Switch>
    <Route path="/" component={HomeRoute} />
    <Route path="/sign-in/*?" component={() => <AuthPages />} />
    <Route path="/sign-up/*?" component={() => <AuthPages signup />} />
    <Route path="/onboarding" component={Onboarding} />
    <Route path="/admin" component={PlatformAdminGate} />
    <Route path="/portal" component={() => <WorkspaceGate title="Overview"><Portal /></WorkspaceGate>} />
    <Route path="/marketplace" component={() => <Guard ispOnly><Shell title="Marketplace"><Marketplace /></Shell></Guard>} />
    <Route path="/provider/inventory" component={() => <Guard providerOnly><Shell title="Inventory"><ProviderInventory /></Shell></Guard>} />
    <Route path="/orders" component={() => <WorkspaceGate title="Orders"><OrdersPage /></WorkspaceGate>} />
    <Route path="/subscriptions" component={() => <WorkspaceGate title="Subscriptions"><Subscriptions /></WorkspaceGate>} />
    <Route path="/invoices" component={() => <WorkspaceGate title="Invoices"><Invoices /></WorkspaceGate>} />
    <Route path="/wallet" component={() => <WorkspaceGate title="Wallet"><WalletPage /></WorkspaceGate>} />
    <Route component={NotFound} />
  </Switch>;
}
function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><TooltipProvider><WouterRouter base={basePath}><AppRoutes /></WouterRouter><Toaster /></TooltipProvider></AuthProvider></QueryClientProvider>;
}
export default App;
