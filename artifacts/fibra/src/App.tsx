import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react';
import { shadcn } from '@clerk/themes';
import { Activity, ArrowRight, ArrowUpRight, Bell, Cable, Check, ChevronDown, CircleDollarSign, Clock3, Command, CreditCard, FileText, Filter, Globe2, Layers3, LogOut, MapPin, Menu, Network, Plus, Search, ShieldCheck, Signal, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { Link, Redirect, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import {
  getGetDashboardQueryKey, getGetProviderInventoryQueryKey, getGetWorkspaceContextQueryKey,
  getListInvoicesQueryKey, getListMarketplaceInventoryQueryKey, getListSubscriptionsQueryKey,
  useCreateDemarcation, useCreateInvoiceReminder, useCreateOdp, useCreateOdpGroup,
  useCreateSubscription, useCreateWorkspace, useGetDashboard, useGetProviderInventory,
  useGetWorkspaceContext, useListInvoices, useListMarketplaceInventory, useListSubscriptions,
  useSetPriceRule, useUpdateInvoice, useUpdateOdp, useUpdateSubscription,
} from '@workspace/api-client-react';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import PlatformAdmin from '@/pages/platform-admin';
import '@/index.css';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
function stripBase(path: string) { return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path; }
if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');

const appearance = {
  theme: shadcn, cssLayerName: 'clerk',
  options: { logoPlacement: 'inside' as const, logoLinkUrl: basePath || '/', logoImageUrl: `${window.location.origin}${basePath}/logo.svg` },
  variables: { colorPrimary: '#e99836', colorForeground: '#1b343a', colorMutedForeground: '#617176', colorDanger: '#c6433d', colorBackground: '#fbf9f4', colorInput: '#fffdf9', colorInputForeground: '#1b343a', colorNeutral: '#1b343a', fontFamily: 'Manrope, sans-serif', borderRadius: '0.75rem' },
  elements: {
    rootBox: 'w-full flex justify-center', cardBox: 'bg-[#fbf9f4] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-xl',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none', footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#1b343a] font-bold', headerSubtitle: 'text-[#617176]', socialButtonsBlockButtonText: 'text-[#1b343a] font-semibold',
    formFieldLabel: 'text-[#1b343a] font-semibold', footerActionLink: 'text-[#a85a13] font-semibold', footerActionText: 'text-[#617176]',
    dividerText: 'text-[#617176]', identityPreviewEditButton: 'text-[#a85a13]', formFieldSuccessText: 'text-[#27776e]', alertText: 'text-[#a73530]',
    logoBox: 'rounded-xl', logoImage: 'rounded-lg', socialButtonsBlockButton: 'border-[#e3ddd2] hover:bg-[#f3efe7]',
    formButtonPrimary: 'bg-[#e99836] hover:bg-[#d98625] text-[#1b343a] shadow-none', formFieldInput: 'border-[#ddd6ca] bg-[#fffdf9] text-[#1b343a] focus:border-[#e99836]',
    footerAction: 'text-[#617176]', dividerLine: 'bg-[#e3ddd2]', alert: 'border-[#e7c6c0] bg-[#fff5f2]',
    otpCodeFieldInput: 'border-[#ddd6ca] bg-[#fffdf9] text-[#1b343a]', formFieldRow: 'gap-2', main: 'gap-5',
  },
};

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const id = user?.id ?? null;
    if (last.current !== undefined && last.current !== id) qc.clear();
    last.current = id;
  }), [addListener, qc]);
  return null;
}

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
  return <main className="auth-scene"><div className="auth-aside"><Link href="/" className="auth-brand"><Brand inverse /></Link><div className="auth-pitch"><div className="micro-label"><span className="live-pulse" /> NETWORK OPERATIONS, CONNECTED</div><h1>Make the last mile<br /><em>make sense.</em></h1><p>One clear view of capacity, pricing and service across every fiber partner.</p><div className="auth-foot"><span>FTTH, without the blind spots.</span><span className="font-mono">FIBRA / 01</span></div></div><div className="auth-waves"><i /><i /><i /><i /></div></div><div className="auth-main"><Link href="/" className="auth-mobile-brand"><Brand /></Link>{signup ? <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} /> : <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />}</div></main>;
}

function Home() {
  const { isLoaded, isSignedIn } = useAuth();
  const context = useGetWorkspaceContext({ query: { enabled: !!isLoaded && !!isSignedIn, queryKey: getGetWorkspaceContextQueryKey(), retry: false } });
  if (isLoaded && isSignedIn) {
    if (context.isLoading) return <Loading label="Checking your workspace" />;
    if (context.isError) return <Problem retry={() => void context.refetch()} />;
    return <Redirect to={context.data?.isSuperadmin ? "/admin" : "/portal"} />;
  }
  return <main className="landing">
    <header className="landing-nav"><Link href="/" className="logo-link"><Brand /></Link><nav><a href="#network">Network</a><a href="#how-it-works">How it works</a><Link href="/sign-in" className="nav-login">Sign in <ArrowRight size={15} /></Link></nav></header>
    <section className="hero fiber-grid">
      <div className="hero-copy reveal"><div className="micro-label"><span className="live-pulse" /> THE FTTH OPERATIONS MARKETPLACE</div><h1>Fiber access,<br /><em>finally in focus.</em></h1><p>Publish real capacity. Find the right port. Know exactly what it costs — before you commit.</p><div className="hero-actions"><Link href="/sign-up" className="btn btn-primary">Build your workspace <ArrowRight size={16} /></Link><Link href="/sign-in" className="btn btn-outline">Sign in</Link></div><div className="hero-proof"><ShieldCheck size={16} /><span>Clear availability. Transparent recurring prices. No guesswork.</span></div></div>
      <div className="network-art reveal-delay" aria-label="Illustration of connected fiber network"><div className="art-top"><span>FIBRA / LIVE NETWORK</span><span><i className="live-pulse" /> OPTICAL PATH ACTIVE</span></div><svg viewBox="0 0 600 430" role="img" aria-label="Fiber network topology"><defs><linearGradient id="fiber-line" x1="0" x2="1"><stop stopColor="#e99b3c" /><stop offset="1" stopColor="#70c7bd" /></linearGradient></defs><path className="fiber-path" d="M83 218H214M214 218L318 108M214 218L330 218M214 218L318 332M330 218H500M318 108L500 218M318 332L500 218" /><path className="fiber-path faint" d="M83 218L318 108M83 218L318 332" /><circle cx="83" cy="218" r="38" className="node-main" /><circle cx="214" cy="218" r="25" className="node-mid" /><circle cx="318" cy="108" r="20" className="node-small" /><circle cx="330" cy="218" r="20" className="node-small" /><circle cx="318" cy="332" r="20" className="node-small" /><circle cx="500" cy="218" r="34" className="node-end" /><text x="83" y="225" textAnchor="middle">CORE</text><text x="214" y="267" textAnchor="middle">DEMARCATION</text><text x="318" y="76" textAnchor="middle">ODP-018</text><text x="330" y="261" textAnchor="middle">ODP-024</text><text x="318" y="376" textAnchor="middle">ODP-031</text><text x="500" y="224" textAnchor="middle">ISP</text><rect x="365" y="129" width="112" height="30" rx="15" className="art-tag" /><text x="421" y="149" textAnchor="middle" className="tag-text">12 PORTS OPEN</text><circle className="signal-particle" cx="0" cy="0" r="4"><animateMotion dur="3.2s" repeatCount="indefinite" path="M83 218H214L318 108" /></circle><circle className="signal-particle second" cx="0" cy="0" r="4"><animateMotion dur="3.8s" repeatCount="indefinite" path="M83 218H214L330 218H500" /></circle></svg><div className="art-legend"><span><b className="legend-orange" /> Provider core</span><span><b className="legend-teal" /> Available handoff</span><span className="font-mono">37.7749° N / 122.4194° W</span></div></div>
    </section>
    <section className="signal-strip"><div><span className="font-mono">01</span> Capacity you can verify</div><div><span className="font-mono">02</span> Pricing you can trust</div><div><span className="font-mono">03</span> Services you can manage</div></section>
    <section className="story-section" id="network"><div className="story-heading"><div className="eyebrow">A BETTER HANDOFF</div><h2>From street-side fiber<br />to a service that’s live.</h2></div><div className="story-content"><p>Fibra gives providers and ISPs the same reliable picture of the access network. No stale spreadsheets. No surprises after sign-up.</p><div className="story-steps"><article><span className="step-index">01 / PUBLISH</span><h3>Map what’s there.</h3><p>Structure demarcations, ODPs, groups and capacity in a shared operational catalog.</p><Network size={20} /></article><article><span className="step-index">02 / DISCOVER</span><h3>Find a usable port.</h3><p>Search by city, compare current availability and see the effective monthly price.</p><Search size={20} /></article><article><span className="step-index">03 / OPERATE</span><h3>Keep the service clear.</h3><p>Manage subscriptions, billing dates and reminders from one trusted workspace.</p><Activity size={20} /></article></div></div></section>
    <section className="trust-band"><div className="trust-symbol"><Cable size={23} /></div><div><div className="eyebrow">BUILT FOR THE PEOPLE ON THE NETWORK</div><h2>Precise where it counts.<br /><span>Fast everywhere else.</span></h2></div><div className="trust-note">Capacity, price and lifecycle status stay close to the action — so teams can move with confidence.</div></section>
    <section className="closing-cta" id="how-it-works"><div className="closing-grid" /><div className="closing-copy"><div className="micro-label"><span className="live-pulse" /> YOUR NETWORK, IN SYNC</div><h2>Put the next port<br />within reach.</h2><p>Start with a provider or ISP workspace. Your network begins here.</p><Link href="/sign-up" className="btn btn-light">Create your workspace <ArrowRight size={16} /></Link></div><div className="closing-ring ring-one" /><div className="closing-ring ring-two" /><div className="closing-ring ring-three" /></section>
    <footer className="landing-footer"><Link href="/" className="logo-link"><Brand /></Link><span>Operational clarity for fiber access.</span><span className="font-mono">FIBRA / FTTH</span></footer>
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
  const [location] = useLocation();
  const { signOut } = useClerk();
  const { user } = useUser();
  const [navOpen, setNavOpen] = useState(false);
  const context = useGetWorkspaceContext();
  const kind = context.data?.workspace?.kind;
  const isPlatformAdmin = !!context.data?.isSuperadmin;
  const navItems = isPlatformAdmin ? [
    { href: '/admin', label: 'Platform admin', icon: ShieldCheck },
  ] : [
    { href: '/portal', label: 'Overview', icon: Command },
    ...(kind === 'isp' ? [{ href: '/marketplace', label: 'Marketplace', icon: Search }] : []),
    ...(kind === 'provider' ? [{ href: '/provider/inventory', label: 'Inventory', icon: Network }] : []),
    { href: '/subscriptions', label: 'Subscriptions', icon: Cable },
    { href: '/invoices', label: 'Invoices', icon: FileText },
  ];
  return <div className="app-shell">
    <aside className={`sidebar ${navOpen ? 'sidebar-open' : ''}`}><Link href={isPlatformAdmin ? '/admin' : '/portal'} className="sidebar-brand"><Brand inverse /></Link><div className="workspace-switch"><span className="workspace-avatar">{isPlatformAdmin ? 'F' : context.data?.workspace?.name?.slice(0, 1) || 'F'}</span><div><b>{isPlatformAdmin ? 'Fibra Platform' : context.data?.workspace?.name || 'Workspace'}</b><small>{isPlatformAdmin ? 'Platform superadmin' : kind === 'isp' ? 'Internet service provider' : 'Network provider'}</small></div>{!isPlatformAdmin && <ChevronDown size={14} />}</div><div className="side-caption">{isPlatformAdmin ? 'CONTROL' : 'OPERATIONS'}</div><nav className="side-nav">{navItems.map(item => <Link key={item.href} href={item.href} onClick={() => setNavOpen(false)} className={`side-link ${location === item.href ? 'side-link-active' : ''}`}><item.icon size={17} /><span>{item.label}</span>{item.href === '/invoices' && <span className="nav-indicator" />}</Link>)}</nav><div className="sidebar-bottom"><div className="status-card"><div className="status-card-head"><span className="live-pulse" /> {isPlatformAdmin ? 'Platform access active' : 'Network healthy'}</div><p>{isPlatformAdmin ? 'All tenant records are available' : 'All systems are operational'}</p><div className="status-bars"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div></div><button className="profile-row" onClick={() => void signOut({ redirectUrl: basePath || '/' })} data-testid="button-sign-out"><span className="profile-avatar">{user?.firstName?.slice(0, 1) || 'U'}</span><span className="profile-info"><b>{user?.fullName || 'Your account'}</b><small>{user?.primaryEmailAddress?.emailAddress || ''}</small></span><LogOut size={15} /></button></div></aside>
    {navOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} />}
    <div className="main-frame"><header className="topbar"><button className="mobile-menu" aria-label="Open navigation" onClick={() => setNavOpen(true)}><Menu size={19} /></button><div className="crumb"><span>Fibra</span><span>/</span><b>{title}</b></div><div className="topbar-right"><span className="workspace-pill"><span className="live-pulse" /> Live workspace</span><button className="icon-button" aria-label="Notifications"><Bell size={17} /></button><div className="top-user">{user?.firstName?.slice(0, 1) || 'U'}</div></div></header><main className="page-content">{children}</main></div>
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
  const createSub = useCreateSubscription();
  const qc = useQueryClient();
  const subscribe = (portId: string) => createSub.mutate({ data: { portId } }, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getListSubscriptionsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getListMarketplaceInventoryQueryKey() }); } });
  return <><SectionTitle eyebrow="PROVIDER NETWORKS" title="Find your next port." detail="Search live FTTH availability across the marketplace." right={<span className="count-chip"><span className="live-pulse" /> Live inventory</span>} />
    <section className="search-panel"><div className="search-heading"><div><SlidersHorizontal size={17} /><b>Find capacity</b></div><span>Updated with provider listings</span></div><div className="search-fields"><label className="search-input"><Search size={17} /><input data-testid="input-marketplace-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search ODP, provider or area" /></label><Field label="City" value={city} onChange={setCity} placeholder="Any city" testId="input-marketplace-city" /><Field label="Max monthly price" type="number" min="0" step="0.01" value={price} onChange={setPrice} placeholder="No limit" testId="input-max-price" /><button className="filter-button" onClick={() => { setQ(''); setCity(''); setPrice(''); }}><X size={15} /> Clear</button></div></section>
    {inventory.isLoading ? <Loading label="Searching provider inventory" /> : inventory.isError ? <Problem retry={() => void inventory.refetch()} /> : !inventory.data?.length ? <Empty title="No matching capacity yet" description="Try a wider location or price range. New provider inventory appears here as it’s published." /> : <><div className="result-meta"><span><b>{inventory.data.length}</b> network {inventory.data.length === 1 ? 'match' : 'matches'}</span><span><Filter size={14} /> Availability checked live</span></div><div className="market-grid">{inventory.data.map(odp => {
      const selectedPort = odp.ports.find(port => port.id === selectedPortByOdp[odp.id]) ?? odp.ports[0];
      return <article key={odp.id} className="market-card" data-testid={`card-marketplace-${odp.id}`}><div className="market-card-top"><span className="provider-token"><Network size={18} /></span><Status value={odp.status} /></div><div className="market-provider">{odp.providerName}</div><h2>{odp.name}</h2><div className="market-code font-mono">{odp.code}</div><div className="market-location"><MapPin size={14} />{odp.city}{odp.address ? ` · ${odp.address}` : ''}{odp.latitude != null && odp.longitude != null && <a className="map-link" href={`https://www.google.com/maps?q=${odp.latitude},${odp.longitude}`} target="_blank" rel="noreferrer">Map <ArrowUpRight size={12} /></a>}</div><div className="market-availability"><div><strong>{odp.availablePorts}</strong><span>available</span></div><div className="capacity-bar"><i style={{ width: `${odp.capacity ? Math.max(4, odp.availablePorts / odp.capacity * 100) : 0}%` }} /></div><small>of {odp.capacity} ports</small></div>{odp.groupNames?.length > 0 && <div className="market-groups">{odp.groupNames.map(group => <span key={group}>{group}</span>)}</div>}<div className="market-card-foot"><div className="market-price"><span>Choose a port</span><select aria-label={`Choose a port at ${odp.name}`} value={selectedPort?.id ?? ''} onChange={e => setSelectedPortByOdp(current => ({ ...current, [odp.id]: e.target.value }))}>{odp.ports.map(port => <option key={port.id} value={port.id}>Port {String(port.portNumber).padStart(2, '0')} · {money(port.effectivePrice, port.currency)}</option>)}</select><b>{money(selectedPort?.effectivePrice, selectedPort?.currency ?? odp.currency)}</b><small>{selectedPort?.effectivePriceScope ? `Price by ${selectedPort.effectivePriceScope}` : 'Provider price not listed'}</small></div><Btn disabled={!selectedPort || selectedPort.effectivePrice == null || createSub.isPending} onClick={() => selectedPort && subscribe(selectedPort.id)} className="subscribe-btn" testId={`button-subscribe-${odp.id}`}>{createSub.isPending ? 'Requesting…' : 'Subscribe'} <ArrowRight size={14} /></Btn></div></article>;
    })}</div></>}
    {createSub.isError && <div className="toast-inline">Subscription could not be started. Please check availability and try again.</div>}
  </>;
}

function ProviderInventory() {
  const inventory = useGetProviderInventory();
  const qc = useQueryClient();
  const demarc = useCreateDemarcation();
  const createOdp = useCreateOdp();
  const updateOdp = useUpdateOdp();
  const createGroup = useCreateOdpGroup();
  const priceRule = useSetPriceRule();
  const [tab, setTab] = useState<'odps' | 'demarcations' | 'groups' | 'prices'>('odps');
  const [form, setForm] = useState<'demarc' | 'odp' | 'group' | 'price' | null>(null);
  const [priceScope, setPriceScope] = useState<'group' | 'odp' | 'port'>('group');
  const [notice, setNotice] = useState('');
  const [capacityDraft, setCapacityDraft] = useState<Record<string, string>>({});
  const done = () => { setForm(null); setNotice('Saved to provider inventory'); window.setTimeout(() => setNotice(''), 2800); void qc.invalidateQueries({ queryKey: getGetProviderInventoryQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getListMarketplaceInventoryQueryKey() }); };
  const save = (fn: { mutate: (v: never, options?: { onSuccess?: () => void }) => void }, data: object) => fn.mutate({ data } as never, { onSuccess: done });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const d = new FormData(e.currentTarget);
    if (form === 'demarc') save(demarc as never, { name: String(d.get('name')), code: String(d.get('code')), city: String(d.get('city')), address: String(d.get('address') || ''), latitude: d.get('latitude') ? Number(d.get('latitude')) : undefined, longitude: d.get('longitude') ? Number(d.get('longitude')) : undefined });
    if (form === 'odp') save(createOdp as never, { name: String(d.get('name')), code: String(d.get('code')), demarcationId: String(d.get('demarcationId')), city: String(d.get('city')), address: String(d.get('address') || ''), latitude: d.get('latitude') ? Number(d.get('latitude')) : undefined, longitude: d.get('longitude') ? Number(d.get('longitude')) : undefined, capacity: Number(d.get('capacity')) });
    if (form === 'group') save(createGroup as never, { name: String(d.get('name')), description: String(d.get('description') || ''), demarcationIds: d.getAll('demarcationIds').map(String), odpIds: d.getAll('odpIds').map(String) });
    if (form === 'price') save(priceRule as never, { scope: String(d.get('scope')), targetId: String(d.get('targetId')), monthlyPrice: Number(d.get('monthlyPrice')), currency: String(d.get('currency')) });
  };
  const tabs = [{ id: 'odps', label: 'ODPs', count: inventory.data?.odps.length }, { id: 'demarcations', label: 'Demarcations', count: inventory.data?.demarcations.length }, { id: 'groups', label: 'Groups', count: inventory.data?.groups.length }, { id: 'prices', label: 'Price rules' }];
  return <><SectionTitle eyebrow="PROVIDER OPERATIONS" title="Network inventory." detail="Manage your handoff points, capacity and recurring prices." right={<Btn onClick={() => setForm(tab === 'demarcations' ? 'demarc' : tab === 'groups' ? 'group' : tab === 'prices' ? 'price' : 'odp')}><Plus size={16} /> Add {tab === 'demarcations' ? 'demarcation' : tab === 'groups' ? 'group' : tab === 'prices' ? 'price rule' : 'ODP'}</Btn>} />
    <div className="inventory-summary"><div><span className="summary-icon"><Network size={17} /></span><div><small>Published ODPs</small><b>{inventory.data?.odps.length ?? '—'}</b></div></div><div><span className="summary-icon"><MapPin size={17} /></span><div><small>Demarcations</small><b>{inventory.data?.demarcations.length ?? '—'}</b></div></div><div><span className="summary-icon"><Layers3 size={17} /></span><div><small>ODP groups</small><b>{inventory.data?.groups.length ?? '—'}</b></div></div><div className="summary-status"><span className="live-pulse" /> Inventory synced</div></div>
    <div className="tab-row">{tabs.map(t => <button key={t.id} onClick={() => setTab(t.id as typeof tab)} className={`tab-button ${tab === t.id ? 'tab-active' : ''}`}>{t.label}{t.count !== undefined && <span>{t.count}</span>}</button>)}</div>
    {inventory.isLoading ? <Loading label="Loading your published network" /> : inventory.isError ? <Problem retry={() => void inventory.refetch()} /> : <div className="panel inventory-panel">
      {tab === 'odps' && (inventory.data?.odps.length ? <div className="table-wrap"><table><thead><tr><th>ODP / CODE</th><th>LOCATION</th><th>DEMARCATION</th><th>PORTS</th><th>STATUS</th><th>CAPACITY / STATUS</th></tr></thead><tbody>{inventory.data.odps.map(o => <tr key={o.id} data-testid={`row-odp-${o.id}`}><td><b>{o.name}</b><small className="table-sub font-mono">{o.code}</small></td><td>{o.city}<small className="table-sub">{o.address || 'Address not set'}</small></td><td>{inventory.data?.demarcations.find(d => d.id === o.demarcationId)?.name || '—'}</td><td><div className="port-cell"><b>{o.availablePorts}</b><span>/ {o.capacity} open</span><div className="capacity-bar"><i style={{ width: `${o.capacity ? Math.max(4, o.availablePorts / o.capacity * 100) : 0}%` }} /></div></div></td><td><Status value={o.status} /></td><td><div className="inventory-edit"><div className="capacity-edit"><input aria-label={`Capacity for ${o.name}`} data-testid={`input-capacity-${o.id}`} type="number" min={Math.max(1, o.capacity - o.availablePorts)} max="512" value={capacityDraft[o.id] ?? String(o.capacity)} onChange={e => setCapacityDraft(current => ({ ...current, [o.id]: e.target.value }))} /><button disabled={updateOdp.isPending || Number(capacityDraft[o.id] ?? o.capacity) === o.capacity} onClick={() => updateOdp.mutate({ id: o.id, data: { capacity: Number(capacityDraft[o.id] ?? o.capacity) } }, { onSuccess: () => { setCapacityDraft(current => ({ ...current, [o.id]: String(Number(capacityDraft[o.id] ?? o.capacity)) })); done(); } })}>Save</button></div><select className="table-select" aria-label={`Update ${o.name} status`} value={o.status} disabled={updateOdp.isPending} onChange={e => updateOdp.mutate({ id: o.id, data: { status: e.target.value as 'active' | 'maintenance' | 'offline' } }, { onSuccess: done })}><option value="active">Active</option><option value="maintenance">Maintenance</option><option value="offline">Offline</option></select></div></td></tr>)}</tbody></table></div> : <Empty title="No ODPs published" description="Add your first optical distribution point to make capacity discoverable." action={<Btn onClick={() => setForm('odp')}><Plus size={15} /> Add ODP</Btn>} />)}
      {tab === 'demarcations' && (inventory.data?.demarcations.length ? <div className="demarc-grid">{inventory.data.demarcations.map(x => <article key={x.id} className="demarc-card"><div className="demarc-card-icon"><MapPin size={18} /></div><div className="eyebrow">{x.code}</div><h3>{x.name}</h3><p>{x.city}{x.address ? ` · ${x.address}` : ''}</p><span>{inventory.data?.odps.filter(o => o.demarcationId === x.id).length || 0} ODPs connected</span></article>)}</div> : <Empty title="No demarcation points" description="Create a handoff point to organize ODPs by network location." action={<Btn onClick={() => setForm('demarc')}><Plus size={15} /> Add demarcation</Btn>} />)}
      {tab === 'groups' && (inventory.data?.groups.length ? <div className="groups-list">{inventory.data.groups.map(g => <article key={g.id} className="group-row"><span className="group-glyph"><Layers3 size={18} /></span><div className="group-main"><b>{g.name}</b><p>{g.description || 'No description'} · {g.odpIds.length} ODPs</p></div><span className="group-locations">{g.demarcationIds.length} demarcations</span><b>{money(g.monthlyPrice, g.currency || 'IDR')}</b></article>)}</div> : <Empty title="No ODP groups" description="Group network points to organize coverage and apply shared prices." action={<Btn onClick={() => setForm('group')}><Plus size={15} /> Create group</Btn>} />)}
      {tab === 'prices' && <div className="price-content"><div className="price-intro"><div className="price-icon"><CircleDollarSign size={21} /></div><div><h3>Recurring price rules</h3><p>Set group, ODP or particular-port prices. ISPs see the highest-priority effective price for each port.</p></div><Btn variant="outline" onClick={() => setForm('price')}><Plus size={15} /> Add rule</Btn></div>{inventory.data?.groups.filter(g => g.monthlyPrice != null).map(g => <div className="price-row" key={`g-${g.id}`}><span className="price-scope">GROUP</span><b>{g.name}</b><span>{g.odpIds.length} ODPs</span><strong>{money(g.monthlyPrice, g.currency || 'IDR')}<small> / month</small></strong></div>)}{inventory.data?.odps.flatMap(o => { const odpRule = o.ports.find(p => p.effectivePriceScope === 'odp'); const portRules = o.ports.filter(p => p.effectivePriceScope === 'port'); return [...(odpRule ? [<div className="price-row" key={`odp-${o.id}`}><span className="price-scope">ODP</span><b>{o.name}</b><span>{o.capacity} ports</span><strong>{money(odpRule.effectivePrice, odpRule.currency || 'IDR')}<small> / month</small></strong></div>] : []), ...portRules.map(p => <div className="price-row" key={`port-${p.id}`}><span className="price-scope">PORT</span><b>{o.name} · Port {String(p.portNumber).padStart(2, '0')}</b><span>Individual override</span><strong>{money(p.effectivePrice, p.currency || 'IDR')}<small> / month</small></strong></div>)]; })}{!inventory.data?.groups.some(g => g.monthlyPrice != null) && !inventory.data?.odps.some(o => o.ports.some(p => p.effectivePriceScope === 'odp' || p.effectivePriceScope === 'port')) && <Empty title="Price it clearly" description="Create group and ODP price rules so ISPs can see recurring costs before subscribing." />}</div>}
    </div>}
    {form && <div className="modal-backdrop" onClick={() => setForm(null)}><div className="form-modal" onClick={e => e.stopPropagation()}><div className="modal-head"><div><div className="eyebrow">PROVIDER INVENTORY</div><h2>{form === 'demarc' ? 'New demarcation' : form === 'odp' ? 'Publish an ODP' : form === 'group' ? 'Create an ODP group' : 'Set recurring price'}</h2></div><button className="icon-button" aria-label="Close form" onClick={() => setForm(null)}><X size={17} /></button></div><form onSubmit={submit} className="modal-form">
       {form === 'demarc' && <><label className="field"><span>Name</span><input name="name" required placeholder="e.g. Mission Central" /></label><label className="field"><span>Code</span><input name="code" required placeholder="e.g. DEM-SF-01" /></label><label className="field"><span>City</span><input name="city" required placeholder="Jakarta Selatan" /></label><label className="field"><span>Address</span><input name="address" placeholder="Street address" /></label><label className="field"><span>Latitude</span><input name="latitude" type="number" step="any" placeholder="-6.2608" /></label><label className="field"><span>Longitude</span><input name="longitude" type="number" step="any" placeholder="106.8132" /></label></>}
       {form === 'odp' && <><label className="field"><span>ODP name</span><input name="name" required placeholder="e.g. Kemang / 018" /></label><label className="field"><span>ODP code</span><input name="code" required placeholder="e.g. ODP-KMG-018" /></label><label className="field"><span>Demarcation point</span><select name="demarcationId" required defaultValue=""><option value="" disabled>Select a demarcation</option>{inventory.data?.demarcations.map(d => <option value={d.id} key={d.id}>{d.name} · {d.city}</option>)}</select></label><label className="field"><span>City</span><input name="city" required placeholder="Jakarta Selatan" /></label><label className="field"><span>Address</span><input name="address" placeholder="Street address" /></label><label className="field"><span>Latitude</span><input name="latitude" type="number" step="any" placeholder="Optional" /></label><label className="field"><span>Longitude</span><input name="longitude" type="number" step="any" placeholder="Optional" /></label><label className="field"><span>Port capacity</span><input name="capacity" type="number" min="1" max="512" required placeholder="16" /></label></>}
      {form === 'group' && <><label className="field"><span>Group name</span><input name="name" required placeholder="e.g. Mission District" /></label><label className="field"><span>Description</span><input name="description" placeholder="Coverage area or service notes" /></label><fieldset className="checkbox-group"><legend>Include demarcations</legend>{inventory.data?.demarcations.map(d => <label key={d.id}><input type="checkbox" name="demarcationIds" value={d.id} /> {d.name} · {d.city}</label>)}</fieldset><fieldset className="checkbox-group"><legend>Include ODPs</legend>{inventory.data?.odps.map(o => <label key={o.id}><input type="checkbox" name="odpIds" value={o.id} /> {o.name} · {o.city}</label>)}</fieldset></>}
       {form === 'price' && <><label className="field"><span>Price scope</span><select name="scope" value={priceScope} onChange={e => setPriceScope(e.target.value as typeof priceScope)}><option value="group">Group</option><option value="odp">ODP</option><option value="port">Particular port</option></select></label><label className="field"><span>Target</span><select key={priceScope} name="targetId" required defaultValue=""><option value="" disabled>Select a target</option>{priceScope === 'group' && <optgroup label="Groups">{inventory.data?.groups.map(g => <option value={g.id} key={`g-${g.id}`}>{g.name}</option>)}</optgroup>}{priceScope === 'odp' && <optgroup label="ODPs">{inventory.data?.odps.map(o => <option value={o.id} key={`o-${o.id}`}>{o.name}</option>)}</optgroup>}{priceScope === 'port' && <optgroup label="Ports">{inventory.data?.odps.flatMap(o => o.ports.map(p => <option value={p.id} key={p.id}>{o.name} · Port {String(p.portNumber).padStart(2, '0')}</option>))}</optgroup>}</select></label><label className="field"><span>Monthly price (IDR)</span><input name="monthlyPrice" type="number" min="0" step="1" required placeholder="275000" /></label><input type="hidden" name="currency" value="IDR" /></>}
      {(demarc.isError || createOdp.isError || createGroup.isError || priceRule.isError) && <p className="form-error">Could not save this change. Review the fields and try again.</p>}<div className="modal-actions"><Btn variant="outline" onClick={() => setForm(null)}>Cancel</Btn><Btn type="submit" disabled={demarc.isPending || createOdp.isPending || createGroup.isPending || priceRule.isPending}>{demarc.isPending || createOdp.isPending || createGroup.isPending || priceRule.isPending ? 'Saving…' : 'Save changes'} <Check size={15} /></Btn></div>
      </form></div></div>}
    {notice && <div className="success-toast"><Check size={15} /> {notice}</div>}
  </>;
}

function Subscriptions() {
  const list = useListSubscriptions();
  const update = useUpdateSubscription();
  const qc = useQueryClient();
  const [show, setShow] = useState<'all' | 'active' | 'cancelled'>('all');
  const subscriptions = list.data || [];
  const visible = subscriptions.filter(s => show === 'all' || s.status === show);
  const setStatus = (id: string, status: 'active' | 'cancelled') => update.mutate({ id, data: { status } }, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getListSubscriptionsQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); void qc.invalidateQueries({ queryKey: getListInvoicesQueryKey() }); } });
  return <><SectionTitle eyebrow="SERVICE LIFECYCLE" title="Subscriptions." detail="Track active services, monthly commitments and billing dates." right={<span className="count-chip">{subscriptions.filter(s => s.status === 'active').length} active services</span>} />
    <div className="lifecycle-strip"><div><span className="lifecycle-number">{subscriptions.length.toString().padStart(2, '0')}</span><span>total services</span></div><div className="lifecycle-sep" /><div><span className="lifecycle-number">{subscriptions.filter(s => s.status === 'active').length.toString().padStart(2, '0')}</span><span>in service</span></div><div className="lifecycle-sep" /><div className="lifecycle-aside"><ShieldCheck size={17} /><span>Every change is recorded against its service.</span></div></div>
    <div className="list-toolbar"><div className="tab-row compact-tabs">{(['all', 'active', 'cancelled'] as const).map(s => <button key={s} onClick={() => setShow(s)} className={`tab-button ${show === s ? 'tab-active' : ''}`}>{s === 'all' ? 'All services' : s === 'active' ? 'Active' : 'Cancelled'}</button>)}</div><span><Clock3 size={14} /> Billing dates in local time</span></div>
     {list.isLoading ? <Loading label="Loading subscriptions" /> : list.isError ? <Problem retry={() => void list.refetch()} /> : !visible.length ? <Empty title="No services in this view" description={show === 'all' ? 'Subscriptions appear here after you secure a port from the marketplace.' : `There are no ${show} services right now.`} action={show === 'all' ? <Link href="/marketplace" className="btn btn-primary">Explore marketplace <ArrowRight size={15} /></Link> : undefined} /> : <div className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>SERVICE</th><th>PROVIDER</th><th>PORT</th><th>MONTHLY</th><th>STARTED</th><th>NEXT BILLING</th><th>STATUS</th><th /></tr></thead><tbody>{visible.map(s => <tr key={s.id} data-testid={`row-subscription-${s.id}`}><td><b>{s.odpName}</b><small className="table-sub">{s.odpId}</small></td><td>{s.providerName}</td><td><span className="font-mono">P-{String(s.portNumber).padStart(2, '0')}</span></td><td><b>{money(s.monthlyPrice, s.currency)}</b><small className="table-sub">recurring</small></td><td>{date(s.startDate)}</td><td>{date(s.nextBillingDate)}</td><td><Status value={s.status} /></td><td>{s.status === 'active' ? <button className="text-action" disabled={update.isPending} onClick={() => { if (window.confirm(`Cancel service for ${s.odpName}?`)) setStatus(s.id, 'cancelled'); }}>Cancel</button> : <span className="invoice-settled">Released</span>}</td></tr>)}</tbody></table></div></div>}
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
  const [, setLocation] = useLocation();
  return <ClerkProvider publishableKey={clerkPubKey} appearance={appearance} signInUrl={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} localization={{ signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to access your network workspace' } }, signUp: { start: { title: 'Join Fibra', subtitle: 'Create an account and set up your network workspace' } } }} routerPush={to => setLocation(stripBase(to))} routerReplace={to => setLocation(stripBase(to), { replace: true })}>
    <ClerkQueryClientCacheInvalidator />
    <Switch>
      <Route path="/" component={HomeRoute} />
      <Route path="/sign-in/*?" component={() => <AuthPages />} />
      <Route path="/sign-up/*?" component={() => <AuthPages signup />} />
      <Route path="/onboarding" component={Onboarding} />
      <Route path="/admin" component={PlatformAdminGate} />
      <Route path="/portal" component={() => <WorkspaceGate title="Overview"><Portal /></WorkspaceGate>} />
      <Route path="/marketplace" component={() => <Guard ispOnly><Shell title="Marketplace"><Marketplace /></Shell></Guard>} />
      <Route path="/provider/inventory" component={() => <Guard providerOnly><Shell title="Inventory"><ProviderInventory /></Shell></Guard>} />
      <Route path="/subscriptions" component={() => <WorkspaceGate title="Subscriptions"><Subscriptions /></WorkspaceGate>} />
      <Route path="/invoices" component={() => <WorkspaceGate title="Invoices"><Invoices /></WorkspaceGate>} />
      <Route component={NotFound} />
    </Switch>
  </ClerkProvider>;
}
function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={basePath}><AppRoutes /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}
export default App;
