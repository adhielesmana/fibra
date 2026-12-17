import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk, useUser } from '@clerk/react';
import { shadcn } from '@clerk/themes';
import { Activity, ArrowRight, ArrowUpRight, Bell, Cable, Check, ChevronDown, CircleDollarSign, Clock3, Command, CreditCard, FileText, Filter, Globe2, Layers3, LogOut, MapPin, Menu, Network, Plus, Search, ShieldCheck, Signal, SlidersHorizontal, Sparkles, UsersRound, X } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Link, Redirect, Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import {
  getGetDashboardQueryKey, getGetProviderInventoryQueryKey, getGetWorkspaceContextQueryKey,
  useCreateDemarcation, useCreateInvoiceReminder, useCreateOdp, useCreateOdpGroup,
  useCreateWorkspace, useGetDashboard, useGetProviderInventory,
  useGetWorkspaceContext, useListInvoices, useListSubscriptions,
  getListInvoicesQueryKey, getListProviderFeeReceivablesQueryKey, getListSubscriptionsQueryKey,
  getGetWalletQueryKey,
  useListProviderFeeReceivables, useReviewInvoicePayment, useRetryInvoicePaymentNotification, useSetPriceRule, useSubmitInvoicePayment,
  useSubmitProviderFeePayment, usePayProviderFeeWithWallet, useSubmitProviderFeeDispute, useUpdateOdp, useUpdateSubscription,
} from '@workspace/api-client-react';
import { AdminOperations, FieldPage, MarketplacePage, ProviderInventoryPage, ProviderOperationsPage, TicketsPage, VerificationPage, WalletPage } from '@/pages/operations';
import { AcceptInvitationPage, TeamPage } from '@/pages/team';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import '@/index.css';

const queryClient = new QueryClient();
const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
maplibregl.setWorkerUrl(maplibreWorkerUrl);
function stripBase(path: string) { return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path; }
if (!clerkPubKey) throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');

const appearance = {
  theme: shadcn, cssLayerName: 'clerk',
  options: { logoPlacement: 'inside' as const, logoLinkUrl: basePath || '/', logoImageUrl: `${window.location.origin}${basePath}/fibra-logo.png` },
  variables: { colorPrimary: '#1766d5', colorForeground: '#102c4a', colorMutedForeground: '#627b9a', colorDanger: '#b9473e', colorBackground: '#ffffff', colorInput: '#ffffff', colorInputForeground: '#102c4a', colorNeutral: '#102c4a', fontFamily: "'Space Grotesk', sans-serif", borderRadius: '0.5rem' },
  elements: {
    rootBox: 'w-full flex justify-center', cardBox: 'bg-white border border-[#dce7f4] rounded-lg w-[440px] max-w-full overflow-hidden shadow-[0_18px_45px_rgba(34,83,137,.12)]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none', footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#102c4a] font-bold', headerSubtitle: 'text-[#627b9a]', socialButtonsBlockButtonText: 'text-[#102c4a] font-semibold',
    formFieldLabel: 'text-[#102c4a] font-semibold', footerActionLink: 'text-[#1766d5] font-semibold', footerActionText: 'text-[#627b9a]',
    dividerText: 'text-[#627b9a]', identityPreviewEditButton: 'text-[#1766d5]', formFieldSuccessText: 'text-[#27776e]', alertText: 'text-[#a73530]',
    logoBox: 'rounded-lg', logoImage: 'rounded-md', socialButtonsBlockButton: 'border-[#dce7f4] hover:bg-[#f2f8ff]',
    formButtonPrimary: 'bg-[#1766d5] hover:bg-[#0f56bd] text-white shadow-none', formFieldInput: 'border-[#cbd9eb] bg-white text-[#102c4a] focus:border-[#1766d5]',
    footerAction: 'text-[#627b9a]', dividerLine: 'bg-[#e1eaf4]', alert: 'border-[#e7c6c0] bg-[#fff5f2]',
    otpCodeFieldInput: 'border-[#cbd9eb] bg-white text-[#102c4a]', formFieldRow: 'gap-2', main: 'gap-5',
  },
};

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const last = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const id = user?.id ?? null;
    if (last.current !== undefined && last.current !== id) {
      qc.clear();
      try { window.localStorage.removeItem('fibra-active-workspace-id'); } catch { /* Storage may be disabled. */ }
    }
    last.current = id;
  }), [addListener, qc]);
  return null;
}

function Brand({ inverse = false }: { inverse?: boolean }) {
  return <span className={`brand ${inverse ? 'brand-inverse' : ''}`}><img className="brand-logo" src={`${basePath}/fibra-logo.png`} alt="Fibra" /></span>;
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
  const [redirectUrl] = useState(() => {
    try { return window.sessionStorage.getItem('fibra-auth-redirect'); } catch { return null; }
  });
  useEffect(() => {
    if (!signup) return;
    const referralCode = new URLSearchParams(window.location.search).get('ref')?.trim();
    if (!referralCode) return;
    try { window.sessionStorage.setItem('fibra-referral-code', referralCode); } catch { /* Storage may be disabled. */ }
  }, [signup]);
  return <main className="auth-page landing">
    <header className="landing-nav auth-nav">
      <Link href="/" className="logo-link" aria-label="Fibra home" data-testid="link-auth-home"><Brand /></Link>
      <nav className="auth-nav-links" aria-label="Fibra navigation">
        <Link href="/#coverage" data-testid="link-auth-coverage">Coverage</Link>
        <Link href="/#how-it-works" data-testid="link-auth-how-it-works">How it works</Link>
        <Link href="/#for-teams" data-testid="link-auth-for-teams">For teams</Link>
      </nav>
      <div className="home-nav-actions">
        <span>{signup ? 'Already have an account?' : 'New to Fibra?'}</span>
        <Link href={signup ? '/sign-in' : '/sign-up'} className="nav-get-started" data-testid="link-auth-switch">
          {signup ? 'Sign in' : 'Create account'}
        </Link>
      </div>
    </header>
    <section className="auth-layout">
      <div className="auth-intro">
        <div className="hero-badge"><span className="live-pulse" /> OPEN-ACCESS FTTH MARKETPLACE</div>
        <h1>Fiber access,<br /><span>made findable.</span></h1>
        <p>Providers publish the network details they choose to share. ISPs discover serviceable locations, compare port capacity and pricing, then subscribe to access.</p>
        <div className="auth-benefits">
          <span><Network size={16} /> Clear handoffs</span>
          <span><Layers3 size={16} /> Capacity in view</span>
          <span><ShieldCheck size={16} /> Provider-led networks</span>
        </div>
        <figure className="auth-graphic">
          <img src={`${basePath}/fibra-neighborhood.webp`} alt="Illustrative fiber access network connecting provider infrastructure to homes." />
          <figcaption><span>Illustrative FTTH topology</span><span className="font-mono">FIBRA / FTTH</span></figcaption>
        </figure>
      </div>
      <div className="auth-form-wrap">
        {signup
          ? <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} forceRedirectUrl={redirectUrl ?? undefined} />
          : <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} forceRedirectUrl={redirectUrl ?? undefined} />}
      </div>
    </section>
    <footer className="landing-footer auth-footer">
      <Link href="/" className="logo-link" aria-label="Fibra home" data-testid="link-auth-footer-home"><Brand /></Link>
      <span className="auth-footer-note">Open-access FTTH marketplace</span>
      <span className="auth-footer-meta">FIBRA · FTTH NETWORK</span>
    </footer>
  </main>;
}

function LandingMap() {
  const mapElement = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mapElement.current) return;
    const map = new maplibregl.Map({
      container: mapElement.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [106.8272, -6.2186],
      zoom: 12.1,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    const assets = [
      { coords: [106.8272, -6.2186] as [number, number], type: 'core', label: 'Demarcation · South Jakarta' },
      { coords: [106.8158, -6.2041] as [number, number], type: 'odp', label: 'ODP · Setiabudi' },
      { coords: [106.8398, -6.2079] as [number, number], type: 'odp', label: 'ODP · Kuningan' },
      { coords: [106.8409, -6.2324] as [number, number], type: 'odp', label: 'ODP · Pancoran' },
      { coords: [106.8051, -6.232] as [number, number], type: 'odp', label: 'ODP · Kemang' },
      { coords: [106.851, -6.1935] as [number, number], type: 'odp', label: 'ODP · Menteng' },
    ];
    assets.forEach(asset => {
      const pin = document.createElement('div');
      pin.className = `landing-map-pin ${asset.type === 'core' ? 'is-core' : ''}`;
      pin.setAttribute('role', 'img');
      pin.setAttribute('aria-label', `${asset.label} (illustrative sample)`);
      new maplibregl.Marker({ element: pin, anchor: 'center' }).setLngLat(asset.coords).addTo(map);
    });
    const links: GeoJSON.Feature<GeoJSON.LineString>[] = assets.slice(1).map((asset, index) => ({
      type: 'Feature',
      properties: { index },
      geometry: { type: 'LineString', coordinates: [[assets[0].coords[0], assets[0].coords[1]], asset.coords] },
    }));
    map.on('load', () => {
      map.addSource('illustrative-fiber', { type: 'geojson', data: { type: 'FeatureCollection', features: links } });
      map.addLayer({
        id: 'illustrative-fiber-lines',
        type: 'line',
        source: 'illustrative-fiber',
        paint: { 'line-color': '#c77b35', 'line-width': 2, 'line-opacity': 0.72, 'line-dasharray': [2, 2] },
      });
    });
    return () => map.remove();
  }, []);
  return <div ref={mapElement} className="landing-map" role="region" aria-label="Illustrative FTTH access network map showing one demarcation point connected to sample ODP locations around South Jakarta" />;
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
    <header className="landing-nav">
      <Link href="/" className="logo-link" aria-label="Fibra home"><Brand /></Link>
      <nav className="home-nav-links" aria-label="Main navigation"><a href="#coverage" data-testid="link-marketplace">Coverage</a><a href="#how-it-works" data-testid="link-how-it-works">How it works</a><a href="#for-teams">For teams</a></nav>
      <div className="home-nav-actions"><Link href="/sign-in" className="nav-login" data-testid="link-sign-in">Sign in</Link><Link href="/sign-up" className="nav-get-started" data-testid="link-create-workspace">Get started <ArrowUpRight size={15} /></Link></div>
    </header>
    <section className="hero-field" id="marketplace">
      <div className="hero-core">
        <div className="hero-copy">
          <div className="hero-badge"><span className="live-pulse" /> OPEN-ACCESS FTTH MARKETPLACE</div>
          <h1>Fiber access,<br /><span>made findable.</span></h1>
          <p>Providers publish the network details they choose to share. ISPs discover serviceable locations, compare port capacity and pricing, then subscribe to access.</p>
          <div className="hero-actions"><Link href="/sign-up" className="btn btn-primary" data-testid="link-create-workspace">Get started <ArrowRight size={16} /></Link><a href="#how-it-works" className="btn btn-outline"><span className="play-mark">→</span> See how it works</a></div>
          <div className="hero-benefits" aria-label="Marketplace benefits">
            <div><Network size={20} /><span>Clear<br />handoffs</span></div>
            <div><Layers3 size={20} /><span>Capacity<br />in view</span></div>
            <div><ShieldCheck size={20} /><span>Provider-led<br />networks</span></div>
            <div><CircleDollarSign size={20} /><span>Visible port<br />pricing</span></div>
          </div>
        </div>
        <figure className="hero-graphic">
          <img src={`${basePath}/fibra-neighborhood.webp`} alt="Illustrative isometric neighborhood: an OLT building connects by cyan fiber routes to street-side distribution points and homes." />
          <span className="illustration-note">Illustrative FTTH topology</span>
          <span className="art-label art-label-olt"><i />Provider OLT<br /><b>Demarcation</b></span>
          <span className="art-label art-label-odp"><i />Shared fiber<br /><b>ODP distribution</b></span>
          <span className="art-label art-label-homes"><i />Connected homes<br /><b>ISP access</b></span>
          <figcaption className="hero-art-caption">Provider-owned network · sample illustration</figcaption>
        </figure>
      </div>
    </section>
    <section className="exchange-strip" id="how-it-works" aria-label="What Fibra is and how the marketplace works">
      <div className="what-is"><span className="section-kicker">THE MARKETPLACE</span><h2>What is Fibra?</h2><p>An open-access exchange for provider-published FTTH infrastructure and ISP access subscriptions. Physical networks remain with their providers.</p></div>
      <div className="steps-block"><span className="section-kicker">HOW IT WORKS</span><div className="exchange-steps">
        <article><span className="step-icon"><Network size={22} /></span><b>Provider lists</b><small>Demarcation, ODPs, capacity and terms</small></article>
        <ArrowRight className="step-arrow" size={17} />
        <article><span className="step-icon"><Search size={22} /></span><b>ISP discovers</b><small>Locations and available access</small></article>
        <ArrowRight className="step-arrow" size={17} />
        <article><span className="step-icon"><Cable size={22} /></span><b>ISP subscribes</b><small>To a provider's available port</small></article>
        <ArrowRight className="step-arrow" size={17} />
        <article><span className="step-icon"><Activity size={22} /></span><b>ISP connects</b><small>Its own customers</small></article>
      </div></div>
    </section>
    <section className="benefits-section" id="for-teams">
      <div className="benefits-heading"><span className="section-kicker">ONE EXCHANGE, TWO SIDES</span><h2>Useful detail at every handoff.</h2><p>Designed around the real information teams need to agree on access.</p></div>
      <div className="benefit-grid">
        <article className="benefit-card"><span className="benefit-icon"><MapPin size={25} /></span><h3>See where access lives</h3><p>Explore provider-published demarcation points and ODP locations on one map.</p></article>
        <article className="benefit-card"><span className="benefit-icon"><Layers3 size={25} /></span><h3>Understand capacity</h3><p>Review available ports and the groups or distribution points behind a listing.</p></article>
        <article className="benefit-card"><span className="benefit-icon"><CircleDollarSign size={25} /></span><h3>Know the terms</h3><p>See recurring port prices attached to the access listing before subscribing.</p></article>
        <article className="benefit-card"><span className="benefit-icon"><ShieldCheck size={25} /></span><h3>Keep ownership clear</h3><p>Providers own and operate their infrastructure. Fibra makes published access discoverable.</p></article>
      </div>
    </section>
    <section className="atlas-section" id="coverage">
      <div className="atlas-intro"><div className="eyebrow">A SHARED VIEW OF THE LAST MILE</div><h2>Find the fiber<br />where it lives.</h2><p>Coverage is physical. Fibra brings the demarcation, neighborhood distribution point and port terms into one place — so teams can make decisions with the same map in front of them.</p><div className="atlas-key"><span><i className="key-core" /> Provider demarcation</span><span><i className="key-odp" /> ODP access point</span></div><small>Illustrative locations and connections · not live inventory</small></div>
      <div className="atlas-frame">
        <div className="atlas-header"><div><span className="map-kicker">NETWORK ATLAS / SAMPLE</span><strong>South Jakarta, Indonesia</strong></div><span className="map-sample-tag">ILLUSTRATIVE SAMPLE</span></div>
        <div className="atlas-map"><LandingMap /><div className="map-map-label"><MapPin size={13} /> JAKARTA SELATAN <span>12.1 / ZOOM</span></div><aside className="map-inspector" aria-label="Illustrative marketplace listing preview"><div className="inspector-top"><span>LISTING PREVIEW</span><i>EXAMPLE</i></div><b>ODP-KMG-014</b><small>Kemang · South Jakarta</small><div className="inspector-capacity"><span>PORT CAPACITY</span><strong>08 <i>/ 24</i></strong></div><div className="inspector-ports" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < 4 ? 'port-open' : ''} />)}</div><div className="inspector-price"><span>RECURRING / MONTH</span><b>IDR 275,000</b></div><small className="inspector-disclaimer">Illustrative sample · not live inventory</small></aside></div>
        <div className="atlas-foot"><span>MAP DATA © OPENFREEMAP · © OPENSTREETMAP</span><span>ACCESS MODEL / FTTH</span></div>
      </div>
    </section>
    <section className="listing-specimen" aria-label="Illustrative inventory example">
      <div className="specimen-lead"><span className="eyebrow">A LISTING, WITH THE DETAILS IN PLACE</span><h2>Know what the handoff includes.</h2><p>Not a coverage claim. A practical example of the information a provider can make available to an ISP.</p></div>
      <div className="specimen-card"><div className="specimen-top"><span className="asset-mark">ODP</span><div><small>ILLUSTRATIVE LISTING</small><b>ODP-KMG-014</b><span>Kemang · South Jakarta</span></div><span className="sample-disclaimer">SAMPLE DATA</span></div><div className="specimen-details"><div><small>AVAILABLE PORTS</small><b>8 <i>of 24</i></b><span className="capacity-bars">{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < 4 ? 'bar-free' : ''} />)}</span></div><div><small>RECURRING PORT PRICE</small><b>IDR 275,000 <i>/ month</i></b><span>Price shown for illustration only</span></div><div className="specimen-status"><i /> SERVICEABLE EXAMPLE</div></div></div>
    </section>
    <section className="trust-band"><div className="trust-symbol"><Cable size={23} /></div><div><span className="section-kicker">OPEN ACCESS, CLEAR OWNERSHIP</span><h2>Fibra connects the marketplace.<br /><span>Providers run the network.</span></h2></div><p className="trust-note">Providers retain ownership and operation of their physical infrastructure. Fibra helps ISPs discover the access those providers choose to publish.</p></section>
    <section className="closing-cta">
      <div className="closing-copy"><span className="section-kicker">FOR NETWORK PROVIDERS AND ISPs</span><h2>Make the next handoff clear.</h2><p>List provider-owned access or find the right FTTH port for your ISP.</p></div>
      <Link href="/sign-up" className="btn btn-light">Create a workspace <ArrowRight size={16} /></Link>
      <div className="closing-illustration" aria-hidden="true"><span /><span /><span /><i /><i /><i /></div>
    </section>
    <footer className="landing-footer"><Link href="/" className="logo-link"><Brand /></Link><span>Operational clarity for fiber access.</span><span>FIBRA / FTTH</span><Link href="/sign-in">Sign in <ArrowUpRight size={13} /></Link></footer>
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
  const { signOut } = useClerk();
  const { user } = useUser();
  const queryClient = useQueryClient();
  const [navOpen, setNavOpen] = useState(false);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const context = useGetWorkspaceContext();
  const kind = context.data?.workspace?.kind;
  const isPlatformAdmin = !!context.data?.isSuperadmin;
  const workspaces = context.data?.workspaces ?? [];
  useEffect(() => {
    if (!context.isSuccess) return;
    try {
      const activeId = context.data?.workspace?.id;
      if (activeId) window.localStorage.setItem('fibra-active-workspace-id', activeId);
      else window.localStorage.removeItem('fibra-active-workspace-id');
    } catch { /* Storage may be disabled. */ }
  }, [context.data?.workspace?.id, context.isSuccess]);
  function switchWorkspace(id: string) {
    if (id === context.data?.workspace?.id) {
      setWorkspaceMenuOpen(false);
      return;
    }
    try { window.localStorage.setItem('fibra-active-workspace-id', id); } catch { /* Storage may be disabled. */ }
    queryClient.clear();
    setWorkspaceMenuOpen(false);
    setNavOpen(false);
    setLocation('/portal');
  }
  const navItems = isPlatformAdmin ? [
    { href: '/admin', label: 'Platform admin', icon: ShieldCheck },
  ] : [
    { href: '/portal', label: 'Overview', icon: Command },
    ...(kind === 'isp' ? [{ href: '/marketplace', label: 'Marketplace', icon: Search }] : []),
    ...(kind === 'provider' ? [{ href: '/provider/inventory', label: 'Inventory', icon: Network }] : []),
    ...(kind === 'provider' ? [{ href: '/provider/operations', label: 'Order operations', icon: Activity }] : []),
    ...(kind ? [{ href: '/workspace/verification', label: 'Verification', icon: ShieldCheck }] : []),
    ...(kind ? [{ href: '/team', label: 'Team', icon: UsersRound }] : []),
    ...(kind ? [{ href: '/wallet', label: 'Wallet', icon: CreditCard }] : []),
    { href: '/field', label: 'Field work', icon: MapPin },
    { href: '/tickets', label: 'Tickets', icon: Signal },
    { href: '/subscriptions', label: 'Subscriptions', icon: Cable },
    { href: '/invoices', label: 'Invoices', icon: FileText },
  ];
  return <div className={`app-shell ${title === 'Overview' ? 'portal-shell' : ''}`}>
    <aside className={`sidebar ${navOpen ? 'sidebar-open' : ''}`}><Link href={isPlatformAdmin ? '/admin' : '/portal'} className="sidebar-brand"><Brand /></Link><button className="workspace-switch" type="button" aria-expanded={workspaceMenuOpen} onClick={() => setWorkspaceMenuOpen(open => !open)} disabled={isPlatformAdmin || workspaces.length < 2}><span className="workspace-avatar">{isPlatformAdmin ? 'F' : context.data?.workspace?.name?.slice(0, 1) || 'F'}</span><div><b>{isPlatformAdmin ? 'Fibra Platform' : context.data?.workspace?.name || 'Workspace'}</b><small>{isPlatformAdmin ? 'Platform superadmin' : kind === 'isp' ? 'Internet service provider' : 'Network provider'}</small></div>{workspaces.length > 1 && !isPlatformAdmin && <ChevronDown size={15} />}</button>{workspaceMenuOpen && <div className="workspace-menu" role="menu">{workspaces.map(workspace => <button type="button" key={workspace.id} role="menuitem" className={workspace.id === context.data?.workspace?.id ? 'workspace-menu-active' : ''} onClick={() => switchWorkspace(workspace.id)}><span>{workspace.name}</span><small>{workspace.kind === 'isp' ? 'ISP' : 'Provider'} · {workspace.role}</small></button>)}</div>}<div className="side-caption">{isPlatformAdmin ? 'CONTROL' : 'OPERATIONS'}</div><nav className="side-nav">{navItems.map(item => <Link key={item.href} href={item.href} onClick={() => setNavOpen(false)} className={`side-link ${location === item.href ? 'side-link-active' : ''}`}><item.icon size={17} /><span>{item.label}</span>{item.href === '/invoices' && <span className="nav-indicator" />}</Link>)}</nav><div className="sidebar-bottom"><div className="status-card"><div className="status-card-head"><ShieldCheck size={14} /> {isPlatformAdmin ? 'Platform control' : 'Tenant-scoped access'}</div><p>{isPlatformAdmin ? 'Manage organizations, network and operations.' : 'Inventory and orders stay within this workspace.'}</p></div><button className="profile-row" onClick={() => void signOut({ redirectUrl: basePath || '/' })} data-testid="button-sign-out"><span className="profile-avatar">{user?.firstName?.slice(0, 1) || 'U'}</span><span className="profile-info"><b>{user?.fullName || 'Your account'}</b><small>{user?.primaryEmailAddress?.emailAddress || ''}</small></span><LogOut size={15} /></button></div></aside>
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
  return <Shell title="Platform administration"><AdminOperations /></Shell>;
}

function Onboarding() {
  const { isLoaded, isSignedIn } = useAuth();
  const [, go] = useLocation();
  const context = useGetWorkspaceContext({ query: { enabled: !!isLoaded && !!isSignedIn, queryKey: getGetWorkspaceContextQueryKey(), retry: false } });
  const create = useCreateWorkspace();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'provider' | 'isp'>('provider');
  const [referralCode, setReferralCode] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('ref')
        || window.sessionStorage.getItem('fibra-referral-code')
        || '';
    } catch { return ''; }
  });
  if (!isLoaded) return <Loading />;
  if (!isSignedIn) return <Redirect to="/" />;
  if (context.isLoading) return <Loading label="Preparing your workspace" />;
  if (context.data?.isSuperadmin) return <Redirect to="/admin" />;
  if (context.data?.workspace && !context.data.needsOnboarding) return <Redirect to="/portal" />;
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate({ data: { name: name.trim(), kind, referralCode: referralCode.trim() || undefined } }, { onSuccess: created => { try { window.sessionStorage.removeItem('fibra-referral-code'); } catch { /* Storage may be disabled. */ } queryClient.setQueryData(getGetWorkspaceContextQueryKey(), created); void queryClient.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); go('/portal'); } }); };
  return <div className="onboarding"><div className="onboard-left"><Link href="/" className="logo-link"><Brand inverse /></Link><div className="onboard-illustration"><div className="orbit orbit-a" /><div className="orbit orbit-b" /><div className="orbit-core"><Cable size={32} /></div><span className="orbit-node node-a" /><span className="orbit-node node-b" /><span className="orbit-node node-c" /><span className="orbit-node node-d" /><div className="orbit-label label-a">ODP / 048</div><div className="orbit-label label-b">14 PORTS LIVE</div></div><div className="onboard-left-copy"><div className="eyebrow">FIRST, SET YOUR CONTEXT</div><h2>One network.<br /><em>One shared picture.</em></h2><p>Choose the workspace that matches the role your team plays in the access network.</p></div><span className="font-mono onboard-version">FIBRA / SETUP 01</span></div><div className="onboard-right"><div className="onboard-progress"><span className="progress-active" /><span /><span /></div><div className="eyebrow">YOUR WORKSPACE</div><h1>Where do you<br />work in the network?</h1><p className="onboard-subtitle">This sets up the tools and views your team needs. You can start operating right away.</p><form onSubmit={submit} className="onboard-form"><Field label="Workspace name" value={name} onChange={setName} placeholder="e.g. Northline Fiber" required testId="input-workspace-name" /><div className="role-picker"><button type="button" className={`role-option ${kind === 'provider' ? 'role-selected' : ''}`} onClick={() => setKind('provider')}><span className="role-icon"><Network size={19} /></span><span><b>Network provider</b><small>Publish access infrastructure and pricing.</small></span><span className="radio-mark">{kind === 'provider' && <i />}</span></button><button type="button" className={`role-option ${kind === 'isp' ? 'role-selected' : ''}`} onClick={() => setKind('isp')}><span className="role-icon"><Globe2 size={19} /></span><span><b>Internet service provider</b><small>Find available ports and manage services.</small></span><span className="radio-mark">{kind === 'isp' && <i />}</span></button></div><Field label="Referral code (optional)" value={referralCode} onChange={setReferralCode} placeholder="Enter a code if you were invited" testId="input-referral-code" />{create.isError && <p className="form-error">Workspace could not be created. Check the details and try again.</p>}<Btn type="submit" disabled={create.isPending || name.trim().length < 2} className="full-btn">{create.isPending ? 'Creating workspace…' : 'Create workspace'} <ArrowRight size={16} /></Btn><p className="onboard-note"><ShieldCheck size={14} /> Your team’s network data stays within this workspace.</p></form></div></div>;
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
  const done = () => { setForm(null); setNotice('Saved to provider inventory'); window.setTimeout(() => setNotice(''), 2800); void qc.invalidateQueries({ queryKey: getGetProviderInventoryQueryKey() }); void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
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
  const workspace = useGetWorkspaceContext();
  const list = useListInvoices();
  const isProvider = workspace.data?.workspace?.kind === 'provider';
  const providerFees = useListProviderFeeReceivables({ query: { enabled: isProvider } });
  const reminder = useCreateInvoiceReminder();
  const submitPayment = useSubmitInvoicePayment();
  const submitFeePayment = useSubmitProviderFeePayment();
  const payFeeWithWallet = usePayProviderFeeWithWallet();
  const submitFeeDispute = useSubmitProviderFeeDispute();
  const reviewPayment = useReviewInvoicePayment();
  const retryPaymentEmail = useRetryInvoicePaymentNotification();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('all');
  const [references, setReferences] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [feeReferences, setFeeReferences] = useState<Record<string, string>>({});
  const [feeDisputeReasons, setFeeDisputeReasons] = useState<Record<string, string>>({});
  const invoices = list.data || [];
  const visible = invoices.filter(i => filter === 'all' || i.status === filter);
  const outstandingByCurrency = invoices.filter(i => i.status === 'unpaid' || i.status === 'overdue' || i.status === 'payment_pending').reduce<Record<string, number>>((sum, i) => ({ ...sum, [i.currency]: (sum[i.currency] || 0) + i.amount }), {});
  const outstanding = Object.entries(outstandingByCurrency);
  const now = new Date().toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const dueSoon = invoices.filter(i => (i.status === 'unpaid' || i.status === 'overdue' || i.status === 'payment_pending') && i.dueDate >= now && i.dueDate <= nextWeek).length;
  const refreshBilling = () => {
    void qc.invalidateQueries({ queryKey: getListInvoicesQueryKey() });
    void qc.invalidateQueries({ queryKey: getListProviderFeeReceivablesQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() });
    void qc.invalidateQueries({ queryKey: getGetWalletQueryKey() });
  };
  const logReminder = (id: string) => reminder.mutate({ id, data: {} }, { onSuccess: refreshBilling });
  const submitTransfer = (id: string) => {
    const bankReference = references[id]?.trim();
    if (!bankReference) return;
    submitPayment.mutate({ id, data: { bankReference } }, {
      onSuccess: () => { setReferences(current => ({ ...current, [id]: '' })); setNotice('Transfer reference submitted for review.'); refreshBilling(); },
      onError: error => setNotice(error instanceof Error ? error.message : 'Transfer reference could not be submitted.'),
    });
  };
  const submitFeeTransfer = (id: string) => {
    const bankReference = feeReferences[id]?.trim();
    if (!bankReference) return;
    submitFeePayment.mutate({ id, data: { bankReference } }, {
      onSuccess: () => {
        setFeeReferences(current => ({ ...current, [id]: '' }));
        setNotice('Fibra fee transfer reference submitted for reconciliation.');
        refreshBilling();
      },
      onError: error => setNotice(error instanceof Error ? error.message : 'Fee transfer reference could not be submitted.'),
    });
  };
  const payFeeFromWallet = (id: string) => {
    if (!window.confirm('Use available wallet credit to pay this Fibra commission fee? This does not pay ISP invoices or supplier settlements.')) return;
    payFeeWithWallet.mutate({ id }, {
      onSuccess: () => { setNotice('Fibra commission fee paid from wallet credit.'); refreshBilling(); },
      onError: error => setNotice(error instanceof Error ? error.message : 'Wallet credit could not be applied to this fee.'),
    });
  };
  const submitFeeDisputeRequest = (id: string) => {
    const reason = feeDisputeReasons[id]?.trim();
    if (!reason || reason.length < 10) return;
    submitFeeDispute.mutate({ id, data: { reason } }, {
      onSuccess: () => {
        setFeeDisputeReasons(current => ({ ...current, [id]: '' }));
        setNotice('Commission dispute submitted for Fibra review.');
        refreshBilling();
      },
      onError: error => setNotice(error instanceof Error ? error.message : 'Commission dispute could not be submitted.'),
    });
  };
  const reviewTransfer = (claimId: string, decision: 'confirmed' | 'rejected') => {
    if (decision === 'confirmed' && !window.confirm('Confirm that this transfer appears in the receiving bank statement? Fibra will record payment but will not move money.')) return;
    const note = window.prompt('Optional reconciliation note') || '';
    reviewPayment.mutate({ id: claimId, data: { decision, note } }, {
      onSuccess: () => { setNotice(decision === 'confirmed' ? 'Transfer confirmed; invoice status and any separate Fibra fee were updated.' : 'Transfer claim rejected.'); refreshBilling(); },
      onError: error => setNotice(error instanceof Error ? error.message : 'Transfer review could not be saved.'),
    });
  };
  return <><SectionTitle eyebrow="BILLING OPERATIONS" title="Invoices." detail="Recurring bills, email reminders and bank-transfer reconciliation. SMTP must be configured on the server for automatic emails." right={<span className="date-chip"><CreditCard size={14} /> Recurring services</span>} />
    <div className="invoice-hero"><div className="invoice-total"><span>Outstanding balance</span><strong className="invoice-total-values">{outstanding.length ? outstanding.map(([currency, amount]) => <span key={currency}>{money(amount, currency)}</span>) : money(0)}</strong><small>Across {invoices.filter(i => i.status === 'unpaid' || i.status === 'overdue' || i.status === 'payment_pending').length} open invoices</small></div><div className="invoice-kpi"><small>Due soon</small><b>{dueSoon}</b><span>Awaiting payment</span></div><div className="invoice-kpi"><small>Overdue</small><b>{invoices.filter(i => i.status === 'overdue').length}</b><span>Needs follow-up</span></div><div className="invoice-orbit"><div className="orbit-ring-inner" /><FileText size={26} /></div></div>
    {notice && <div className="toast-inline" role="status">{notice}</div>}
    {isProvider && <section className="provider-fees-panel">
      <div className="provider-fees-heading"><div><div className="eyebrow">SEPARATE PLATFORM FEE</div><h2>Fibra commission due</h2><p>These fees are separate from ISP invoice payments and provider settlements.</p></div><span>{providerFees.data?.length ?? 0} receivables</span></div>
      {providerFees.isLoading ? <Loading label="Loading provider fee receivables" /> : providerFees.isError ? <Problem retry={() => void providerFees.refetch()} /> : !providerFees.data?.length
        ? <p className="provider-fees-empty">No commission receivables from confirmed direct payments.</p>
        : <div className="provider-fees-list">{providerFees.data.map((rawFee, index) => {
          const fee = rawFee as unknown as {
            id: string; invoiceNumber: string; invoiceAmount: number; commissionBps: number;
            feeAmount: number; currency: string; status: string;
            paymentInstructions: { bankName: string; accountName: string; accountNumber: string } | null;
            payments: Array<{ id: string; status: string; bankReference: string; submittedAt: string }>;
            disputes: Array<{ id: string; status: string; reason: string; submittedAt: string; resolution: string | null; resolutionNote: string | null; resolvedAt: string | null }>;
          };
          const latestPayment = fee.payments?.[0];
          const latestDispute = fee.disputes?.[0];
          return <article className="provider-fee-row" key={fee.id || index}>
            <div className="provider-fee-main"><b>Invoice {fee.invoiceNumber}</b><small>{money(fee.invoiceAmount, fee.currency)} × {(fee.commissionBps / 100).toFixed(2)}%</small></div>
            <strong>{money(fee.feeAmount, fee.currency)}</strong>
            <span className={`provider-fee-status fee-${fee.status}`}>{fee.status === 'payment_pending' ? 'Payment under review' : fee.status === 'paid' ? 'Paid' : fee.status === 'disputed' ? 'Dispute under review' : fee.status === 'waived' ? 'Fee waived' : 'Outstanding'}</span>
            {fee.status === 'outstanding' && <div className="provider-fee-payment">
              {fee.paymentInstructions
                ? <p>Transfer to {fee.paymentInstructions.bankName} · {fee.paymentInstructions.accountName}, account {fee.paymentInstructions.accountNumber}.</p>
                : <p>Fibra has not configured its bank account for commission payments yet.</p>}
              <label><span>Fibra fee transfer reference</span><input value={feeReferences[fee.id] || ''} onChange={event => setFeeReferences(current => ({ ...current, [fee.id]: event.target.value }))} placeholder="Reference from your bank receipt" maxLength={120} /></label>
              <button className="btn btn-primary" disabled={!fee.paymentInstructions || submitFeePayment.isPending || (feeReferences[fee.id] || '').trim().length < 3} onClick={() => submitFeeTransfer(fee.id)}>{submitFeePayment.isPending ? 'Submitting…' : 'Submit fee payment'}</button>
              <button className="btn btn-outline" data-testid={`button-pay-fee-with-wallet-${fee.id}`} disabled={payFeeWithWallet.isPending} onClick={() => payFeeFromWallet(fee.id)}>{payFeeWithWallet.isPending ? 'Applying credit…' : 'Pay with wallet credit'}</button>
            </div>}
            {fee.status === 'outstanding' && <div className="provider-fee-dispute-form">
              <label><span>Dispute this commission</span><textarea value={feeDisputeReasons[fee.id] || ''} onChange={event => setFeeDisputeReasons(current => ({ ...current, [fee.id]: event.target.value }))} placeholder="Explain why you believe this fee is incorrect" maxLength={2000} rows={3} /></label>
              <button className="btn btn-outline" disabled={submitFeeDispute.isPending || (feeDisputeReasons[fee.id] || '').trim().length < 10} onClick={() => submitFeeDisputeRequest(fee.id)}>{submitFeeDispute.isPending ? 'Submitting…' : 'Submit dispute'}</button>
            </div>}
            {latestDispute && <div className="provider-fee-dispute-history">
              <b>{latestDispute.status === 'pending' ? 'Dispute submitted' : `Dispute ${latestDispute.resolution === 'upheld' ? 'upheld' : 'dismissed'}`}</b>
              <span>{latestDispute.reason}</span>
              {latestDispute.resolutionNote && <small>Fibra outcome: {latestDispute.resolutionNote}</small>}
              <small>{latestDispute.status === 'pending' ? `Submitted ${date(latestDispute.submittedAt)}` : `Resolved ${date(latestDispute.resolvedAt || latestDispute.submittedAt)}`}</small>
            </div>}
            {latestPayment && <small className="provider-fee-history">Latest fee transfer: {latestPayment.bankReference} · {latestPayment.status.replace('_', ' ')} · {date(latestPayment.submittedAt)}</small>}
          </article>;
        })}</div>}
    </section>}
    <div className="list-toolbar"><div className="tab-row compact-tabs">{['all', 'unpaid', 'payment_pending', 'overdue', 'paid', 'draft'].map(s => <button key={s} onClick={() => setFilter(s)} className={`tab-button ${filter === s ? 'tab-active' : ''}`}>{s === 'payment_pending' ? 'Transfer review' : s[0].toUpperCase() + s.slice(1)}</button>)}</div><span><FileText size={14} /> {invoices.length} billing records</span></div>
    {list.isLoading ? <Loading label="Loading billing records" /> : list.isError ? <Problem retry={() => void list.refetch()} /> : !visible.length ? <Empty title="No invoices in this view" description="Invoices will appear here as your subscriptions enter their billing cycles." /> : <div className="invoice-list">{visible.map(i => {
      const canSubmit = !isProvider && (i.status === 'unpaid' || i.status === 'overdue') && !!i.paymentInstructions;
      const canReviewDirect = isProvider && i.paymentMode === 'direct_to_provider';
      return <article id={`invoice-${i.id}`} key={i.id} className="invoice-card" data-testid={`card-invoice-${i.id}`}>
        <div className="invoice-card-main"><div className="invoice-doc"><FileText size={18} /></div><div className="invoice-service"><div className="font-mono">{i.invoiceNumber}</div><b>{i.serviceLabel}</b><small>Billing period · {date(i.billingStart)} – {date(i.billingEnd)}</small></div><div className="invoice-due"><small>Due date</small><b>{date(i.dueDate)}</b></div><div className="invoice-amount"><small>Amount due</small><b>{money(i.amount, i.currency)}</b></div><Status value={i.status} /><div className="invoice-actions">{(i.status === 'unpaid' || i.status === 'overdue') && isProvider ? <Btn variant="outline" className="remind-btn" disabled={reminder.isPending} onClick={() => logReminder(i.id)}><Bell size={14} /> Log reminder</Btn> : i.status === 'paid' ? <span className="invoice-settled"><Check size={14} /> Settled</span> : i.status === 'payment_pending' ? <span className="invoice-settled">Under review</span> : <span>—</span>}</div></div>
        {(i.paymentInstructions || i.paymentClaims.length > 0 || canSubmit) && <div className="invoice-payment-panel">
          {i.paymentInstructions && <div className="invoice-bank-details"><span className="invoice-bank-icon"><CreditCard size={15} /></span><div><small>{i.paymentMode === 'fibra_managed' ? 'Transfer to Fibra' : 'Transfer to provider'}</small><b>{i.paymentInstructions.bankName || 'Bank'} · {i.paymentInstructions.accountName}</b><span>Account {i.paymentInstructions.accountNumber}</span></div><span className="invoice-payment-mode">{i.paymentMode === 'fibra_managed' ? 'Fibra-managed' : 'Direct'}</span></div>}
          {canSubmit && <div className="invoice-payment-submit"><label><span>Bank transfer reference</span><input value={references[i.id] || ''} onChange={event => setReferences(current => ({ ...current, [i.id]: event.target.value }))} placeholder="Reference from your bank receipt" maxLength={120} /></label><button className="btn btn-primary" disabled={submitPayment.isPending || (references[i.id] || '').trim().length < 3} onClick={() => submitTransfer(i.id)}>{submitPayment.isPending ? 'Submitting…' : 'Submit transfer'}</button></div>}
          {!isProvider && (i.status === 'unpaid' || i.status === 'overdue') && !i.paymentInstructions && <p className="invoice-bank-missing">Payment account instructions are not configured. Contact the invoice issuer.</p>}
          {i.paymentClaims.map(claim => <div className="invoice-claim-row" key={claim.id}><span className={`claim-dot claim-${claim.status}`} /><div><b>{claim.bankReference}</b><small>Transfer {claim.status.replace('_', ' ')} · {claim.paymentMode === 'fibra_managed' ? 'Fibra account' : 'provider account'}</small>{claim.notification && <small>Email {claim.notification.status === 'sent' ? 'sent' : claim.notification.status === 'failed' ? `failed${claim.notification.deliveryErrorCode ? ` · ${claim.notification.deliveryErrorCode.replaceAll('_', ' ')}` : ''}` : claim.notification.status === 'sending' ? 'sending' : 'queued'}</small>}</div>{canReviewDirect && claim.notification?.status === 'failed' && <button className="text-action" disabled={retryPaymentEmail.isPending} onClick={() => retryPaymentEmail.mutate({ id: claim.id }, { onSuccess: () => { setNotice('Transfer decision email queued for retry.'); refreshBilling(); }, onError: error => setNotice(error instanceof Error ? error.message : 'Transfer decision email could not be retried.') })}>Retry email</button>}{canReviewDirect && claim.status === 'pending' && <div className="invoice-claim-actions"><button className="text-action" disabled={reviewPayment.isPending} onClick={() => reviewTransfer(claim.id, 'rejected')}>Reject</button><button className="text-action" disabled={reviewPayment.isPending} onClick={() => reviewTransfer(claim.id, 'confirmed')}>Confirm receipt</button></div>}</div>)}
        </div>}
        {i.reminders.length > 0 && <div className="reminder-history"><span><Bell size={13} /> Reminder history</span>{i.reminders.map(r => <span key={r.id} className="reminder-item">{r.sentAt ? date(r.sentAt) : r.deliveryStatus}{r.channel === 'email' ? ' · email' : ' · manual'}{r.note ? ` · ${r.note}` : ''}</span>)}</div>}
      </article>;
    })}</div>}
    {(reminder.isError || submitPayment.isError || submitFeePayment.isError || submitFeeDispute.isError || reviewPayment.isError) && <div className="toast-inline">The invoice or fee update could not be saved. Review the details and try again.</div>}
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
      <Route path="/marketplace" component={() => <Guard ispOnly><Shell title="Marketplace"><MarketplacePage /></Shell></Guard>} />
      <Route path="/provider/inventory" component={() => <Guard providerOnly><Shell title="Inventory"><ProviderInventoryPage /></Shell></Guard>} />
      <Route path="/provider/operations" component={() => <Guard providerOnly><Shell title="Order operations"><ProviderOperationsPage /></Shell></Guard>} />
      <Route path="/workspace/verification" component={() => <WorkspaceGate title="Verification"><VerificationPage /></WorkspaceGate>} />
      <Route path="/team" component={() => <WorkspaceGate title="Team"><TeamPage /></WorkspaceGate>} />
      <Route path="/invitations/accept" component={AcceptInvitationPage} />
      <Route path="/verification" component={() => <WorkspaceGate title="Verification"><VerificationPage /></WorkspaceGate>} />
      <Route path="/field" component={() => <WorkspaceGate title="Field work"><FieldPage /></WorkspaceGate>} />
      <Route path="/tickets" component={() => <WorkspaceGate title="Tickets"><TicketsPage /></WorkspaceGate>} />
      <Route path="/wallet" component={() => <WorkspaceGate title="Wallet"><WalletPage /></WorkspaceGate>} />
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
