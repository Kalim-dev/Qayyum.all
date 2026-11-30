import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Fingerprint,
  Mail,
  MapPin,
  Menu,
  Moon,
  Phone,
  Printer,
  Send,
  Sun,
  X,
} from 'lucide-react';
import type { CmsShowcaseItem, PublicSitePayload, WebsiteInquiry } from '../types/erp';
import { DEFAULT_SITE_ASSETS, sanitizePublicAssetUrl } from '../utils/cms';
import { apiRequest } from '../utils/api';

interface PublicMarketingSiteProps {
  site: PublicSitePayload | null;
  isAuthenticatedSession?: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenPortalLogin: () => void;
  onReturnToErp?: () => void;
}

type ShowcaseFilter = 'All' | CmsShowcaseItem['division'];

export const PublicMarketingSite: React.FC<PublicMarketingSiteProps> = ({
  site,
  isAuthenticatedSession = false,
  darkMode,
  onToggleDarkMode,
  onOpenPortalLogin,
  onReturnToErp,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showcaseFilter, setShowcaseFilter] = useState<ShowcaseFilter>('All');

  // Quote Inquiry Form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [division, setDivision] = useState<WebsiteInquiry['division']>('Bag Factory');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const brandName = site?.brandName || 'Markaz Group';
  const logoDataUrl = site?.logoDataUrl ? sanitizePublicAssetUrl(site.logoDataUrl, '') : '';
  const cms = site?.cms;

  const visibleDivisions = useMemo(
    () => (cms?.divisions || []).filter((d) => d.visible),
    [cms?.divisions]
  );

  const visibleShowcase = useMemo(() => {
    const all = (cms?.showcaseItems || []).filter((s) => s.visible);
    if (showcaseFilter === 'All') return all;
    return all.filter((s) => s.division === showcaseFilter);
  }, [cms?.showcaseItems, showcaseFilter]);

  const visibleTestimonials = useMemo(
    () => (cms?.testimonials || []).filter((t) => t.visible),
    [cms?.testimonials]
  );

  const scrollToSection = (id: string) => {
    setMobileNavOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const prefillQuote = (targetDivision: WebsiteInquiry['division'], targetSubject?: string) => {
    setDivision(targetDivision);
    if (targetSubject) {
      setSubject(targetSubject);
    }
    setSubmittedRef(null);
    scrollToSection('quote-inquiry');
  };

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; inquiryId: string }>('/api/public/inquiry', {
        method: 'POST',
        body: { name, phone, email, division, subject, message },
      });
      setSubmittedRef(res.inquiryId);
      setName('');
      setPhone('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!cms) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-800 dark:text-slate-200 text-sm font-bold">
        Loading group portal...
      </div>
    );
  }

  const heroImg = sanitizePublicAssetUrl(cms.heroImageUrl, DEFAULT_SITE_ASSETS.hero);

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#051139] text-[#344767] dark:text-[#F4F5FA] font-normal">
      {/* Argon Top Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-[#E9ECEF] dark:border-white/10 bg-white/95 dark:bg-[#111C44]/95 backdrop-blur-md no-print">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
          {/* Zone 1: Clean single-line Brand Title */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2 min-w-0"
          >
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={`${brandName} logo`}
                className="h-7 w-7 rounded object-contain shrink-0"
              />
            ) : (
              <div className="h-7 w-7 rounded-lg bg-[#5E72E4] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Fingerprint className="h-4 w-4" aria-hidden="true" />
              </div>
            )}
            <strong className="font-display text-base sm:text-lg font-bold tracking-tight text-[#344767] dark:text-white truncate">
              {brandName}
            </strong>
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav aria-label="Primary website navigation" className="hidden md:flex items-center gap-7">
            {cms.showDivisions && (
              <button
                type="button"
                onClick={() => scrollToSection('divisions')}
                className="water-link text-sm font-bold text-[#344767] dark:text-[#E2E4F0] hover:text-[#5E72E4] dark:hover:text-white whitespace-nowrap"
              >
                Divisions
              </button>
            )}
            {cms.showShowcase && (
              <button
                type="button"
                onClick={() => scrollToSection('showcase')}
                className="water-link text-sm font-bold text-[#344767] dark:text-[#E2E4F0] hover:text-[#5E72E4] dark:hover:text-white whitespace-nowrap"
              >
                Showcase
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className="water-link text-sm font-bold text-[#344767] dark:text-[#E2E4F0] hover:text-[#5E72E4] dark:hover:text-white whitespace-nowrap"
            >
              Standards
            </button>
            {cms.showTestimonials && (
              <button
                type="button"
                onClick={() => scrollToSection('reviews')}
                className="water-link text-sm font-bold text-[#344767] dark:text-[#E2E4F0] hover:text-[#5E72E4] dark:hover:text-white whitespace-nowrap"
              >
                Clients
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('quote-inquiry')}
              className="water-link text-sm font-bold text-[#344767] dark:text-[#E2E4F0] hover:text-[#5E72E4] dark:hover:text-white whitespace-nowrap"
            >
              Contact
            </button>
          </nav>

          {/* Zone 3: Single Primary Action + Theme Control */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="crystal-btn p-2 rounded-lg border border-[#E9ECEF] dark:border-white/15 text-[#344767] dark:text-[#E2E4F0] hover:bg-[#F8F9FA] dark:hover:bg-white/10"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isAuthenticatedSession && onReturnToErp ? (
              <button
                type="button"
                onClick={onReturnToErp}
                className="crystal-btn inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[#2DCE89] hover:bg-[#24A46D] px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white whitespace-nowrap transition-colors"
              >
                <span>Return to ERP</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenPortalLogin}
                className="crystal-btn inline-flex items-center gap-1.5 sm:gap-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-white whitespace-nowrap transition-colors shadow-xs"
              >
                <Fingerprint className="h-4 w-4" />
                <span>Portal Login</span>
              </button>
            )}

            <button
              type="button"
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileNavOpen((o) => !o)}
              className="crystal-btn md:hidden p-2 rounded-lg border border-slate-200/90 dark:border-slate-700 text-slate-800 dark:text-slate-200"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-md px-4 py-3 space-y-2">
            {cms.showDivisions && (
              <button
                type="button"
                onClick={() => scrollToSection('divisions')}
                className="block w-full text-start py-1.5 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Divisions
              </button>
            )}
            {cms.showShowcase && (
              <button
                type="button"
                onClick={() => scrollToSection('showcase')}
                className="block w-full text-start py-1.5 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Showcase
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('about')}
              className="block w-full text-start py-1.5 text-sm font-bold text-slate-900 dark:text-slate-100"
            >
              Standards
            </button>
            {cms.showTestimonials && (
              <button
                type="button"
                onClick={() => scrollToSection('reviews')}
                className="block w-full text-start py-1.5 text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                Clients
              </button>
            )}
            <button
              type="button"
              onClick={() => scrollToSection('quote-inquiry')}
              className="block w-full text-start py-1.5 text-sm font-bold text-slate-900 dark:text-slate-100"
            >
              Contact & Quote
            </button>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero Proposition Section */}
        <section className="border-b border-[#E9ECEF] dark:border-white/10 bg-white dark:bg-[#111C44]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-bold tracking-[0.14em] uppercase text-[#5E72E4] dark:text-[#8294F2]">
                    <strong>{cms.heroKicker}</strong>
                  </p>
                  <h1
                    className="mt-4 font-display font-bold tracking-tight text-[#344767] dark:text-white leading-[1.08]"
                    style={{ fontSize: 'clamp(2.1rem, 4vw, 3.45rem)' }}
                  >
                    <strong>{cms.heroTitle}</strong>
                  </h1>
                  <p className="mt-5 text-base sm:text-lg font-normal text-[#67748E] dark:text-[#A8B8D8] leading-relaxed max-w-2xl">
                    {cms.heroSubtitle}
                  </p>

                  {cms.showLiveInventoryStats && site?.liveStats && (
                    <p className="mt-6 text-xs sm:text-sm font-bold text-[#344767] dark:text-[#E2E4F0] tabular-nums">
                      <strong className="font-bold text-[#5E72E4] dark:text-[#8294F2]">{site.liveStats.activeUnits}</strong> Operating Units ·{' '}
                      <strong className="font-bold text-[#5E72E4] dark:text-[#8294F2]">{site.liveStats.societiesCount}</strong> Partner Societies ·{' '}
                      <strong className="font-bold text-[#5E72E4] dark:text-[#8294F2]">{site.liveStats.availablePlots}</strong> Plots Available ·{' '}
                      <strong className="font-bold text-[#5E72E4] dark:text-[#8294F2]">{site.liveStats.savedBlueprints}</strong> Active Packaging Blueprints
                    </p>
                  )}
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => scrollToSection('quote-inquiry')}
                    className="crystal-btn inline-flex items-center gap-2 rounded-xl bg-[#5E72E4] hover:bg-[#324CDD] px-5 py-3 text-sm font-bold text-white whitespace-nowrap transition-colors shadow-sm"
                  >
                    <span>{cms.heroPrimaryCtaLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => scrollToSection('divisions')}
                    className="crystal-btn inline-flex items-center gap-2 rounded-xl border border-[#E9ECEF] dark:border-white/15 bg-[#F8F9FA] dark:bg-[#0B173D] px-5 py-3 text-sm font-bold text-[#344767] dark:text-white hover:bg-[#E9ECEF] dark:hover:bg-white/10 whitespace-nowrap transition-colors"
                  >
                    <span>{cms.heroSecondaryCtaLabel}</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 flex">
                <div className="crystal-card crystal-hover w-full h-full min-h-[340px] overflow-hidden rounded-2xl">
                  <img
                    src={heroImg}
                    alt={`${brandName} headquarters showcase`}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            {/* Full-Width Argon Proof Metrics Strip */}
            {cms.metrics.length > 0 && (
              <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {cms.metrics.map((metric) => (
                  <div
                    key={metric.id}
                    className="crystal-hover rounded-2xl border border-[#E9ECEF] dark:border-white/10 bg-[#F8F9FA] dark:bg-[#0B173D] p-5"
                  >
                    <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#344767] dark:text-white tabular-nums">
                      <strong>{metric.value}</strong>
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#5E72E4] dark:text-[#8294F2]">
                      {metric.label}
                    </p>
                    <p className="mt-1 text-xs font-normal text-[#67748E] dark:text-[#A8B8D8] leading-relaxed">
                      {metric.detail}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Operating Divisions Section */}
        {cms.showDivisions && visibleDivisions.length > 0 && (
          <section id="divisions" className="py-16 lg:py-20 border-b border-[#E9ECEF] dark:border-white/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#5E72E4] dark:text-[#8294F2]">
                  <strong>Group Operating Divisions</strong>
                </p>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#344767] dark:text-white">
                  <strong>Four Specialized Businesses Coordinated for Direct Delivery</strong>
                </h2>
              </div>

              <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
                {visibleDivisions.map((div) => {
                  const divImg = sanitizePublicAssetUrl(div.imageUrl, DEFAULT_SITE_ASSETS.realEstate);
                  const inquiryDivision: WebsiteInquiry['division'] =
                    div.businessUnitId === 'unit-re'
                      ? 'Real Estate'
                      : div.businessUnitId === 'unit-mkt'
                        ? 'Property Marketing'
                        : div.businessUnitId === 'unit-bag'
                          ? 'Bag Factory'
                          : div.businessUnitId === 'unit-carp'
                            ? 'Carpenter CNC'
                            : 'General Group';
                  return (
                    <article
                      key={div.id}
                      className="crystal-card crystal-hover flex flex-col rounded-2xl overflow-hidden"
                    >
                      {/* Argon CardHeader Band */}
                      <div className="crystal-card-header px-5 py-3 flex items-center justify-between gap-4">
                        <strong className="font-mono text-xs font-bold text-[#5E72E4] dark:text-[#8294F2]">
                          {div.numberLabel}. Division
                        </strong>
                        <span className="text-xs font-bold text-[#344767] dark:text-slate-100">
                          {div.subtitle}
                        </span>
                      </div>

                      <div className="aspect-[16/10] w-full overflow-hidden border-b border-blue-200/70 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
                        <img
                          src={divImg}
                          alt={div.title}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div className="p-6 flex-1 flex flex-col justify-between">
                        <div>
                          <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                            <strong>{div.title}</strong>
                          </h3>
                          <p className="mt-2.5 text-sm font-normal text-slate-800 dark:text-slate-100 leading-relaxed">
                            {div.summary}
                          </p>

                          {div.highlights.length > 0 && (
                            <ul className="mt-4 space-y-2 border-t border-blue-100 dark:border-slate-700/80 pt-4">
                              {div.highlights.map((h, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-start gap-2 text-xs font-bold text-slate-800 dark:text-slate-100"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#059669] shrink-0 mt-0.5" />
                                  <span>{h}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="mt-6 pt-4 border-t border-[#E9ECEF] dark:border-white/10">
                          <button
                            type="button"
                            onClick={() => prefillQuote(inquiryDivision, div.title)}
                            className="water-link inline-flex items-center gap-1.5 text-xs font-bold text-[#5E72E4] dark:text-[#8294F2] transition-colors"
                          >
                            <span>{div.ctaLabel}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Featured Showcase & Catalog */}
        {cms.showShowcase && (cms.showcaseItems || []).some((s) => s.visible) && (
          <section id="showcase" className="py-16 lg:py-20 bg-white dark:bg-[#111C44] border-b border-[#E9ECEF] dark:border-white/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#2DCE89] dark:text-emerald-400">
                    <strong>Current Offerings & Production Catalog</strong>
                  </p>
                  <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#344767] dark:text-white">
                    <strong>Featured Plots, Packaging Runs & CNC Millwork</strong>
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 no-print">
                  {(
                    [
                      'All',
                      'Real Estate',
                      'Bag Factory',
                      'Carpenter CNC',
                      'Property Marketing',
                    ] as ShowcaseFilter[]
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setShowcaseFilter(cat)}
                      className={`crystal-btn rounded-lg px-3.5 py-2 text-xs font-bold border transition-colors whitespace-nowrap ${
                        showcaseFilter === cat
                          ? 'bg-[#5E72E4] text-white border-[#5E72E4]'
                          : 'bg-white/80 dark:bg-[#0B173D] text-[#344767] dark:text-slate-200 border-[#E9ECEF] dark:border-white/15 hover:bg-[#F8F9FA] dark:hover:bg-white/10'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-[#E9ECEF] dark:border-white/15 bg-white/80 dark:bg-[#0B173D] px-3 py-2 text-xs font-bold text-[#344767] dark:text-slate-200 hover:bg-[#F8F9FA] dark:hover:bg-white/10"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print Brochure</span>
                  </button>
                </div>
              </div>

              <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {visibleShowcase.map((item) => {
                  const itemImg = sanitizePublicAssetUrl(item.imageUrl, DEFAULT_SITE_ASSETS.realEstate);
                  return (
                    <div
                      key={item.id}
                      className="crystal-card crystal-hover rounded-2xl overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="crystal-card-header px-4 py-2.5 flex items-center justify-between">
                          <strong className="text-[11px] font-bold uppercase tracking-wider text-[#5E72E4] dark:text-[#8294F2]">
                            {item.division}
                            {item.featured ? ' · Flagship' : ''}
                          </strong>
                        </div>
                        <div className="aspect-[16/10] w-full overflow-hidden border-b border-[#E9ECEF] dark:border-white/10 bg-[#F8F9FA] dark:bg-[#051139]">
                          <img
                            src={itemImg}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-5">
                          <h3 className="font-display text-base font-bold text-[#344767] dark:text-white leading-snug">
                            <strong>{item.title}</strong>
                          </h3>
                          <p className="mt-2 text-xs font-normal text-[#67748E] dark:text-slate-200 leading-relaxed">
                            {item.specSummary}
                          </p>
                        </div>
                      </div>

                      <div className="px-5 py-4 border-t border-[#E9ECEF] dark:border-white/10 flex items-center justify-between gap-3 bg-white/80 dark:bg-[#0B173D]">
                        <strong className="font-mono text-sm font-bold text-[#344767] dark:text-white tabular-nums">
                          {item.priceLabel}
                        </strong>
                        <button
                          type="button"
                          onClick={() => prefillQuote(item.division, item.title)}
                          className="crystal-btn inline-flex items-center gap-1 rounded-lg border border-[#5E72E4] bg-[#5E72E4]/10 px-3 py-1.5 text-xs font-bold text-[#5E72E4] dark:text-[#8294F2] hover:bg-[#5E72E4] hover:text-white transition-colors no-print"
                        >
                          <span>Request Quote</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Executive Accountability & Blueprint Workflow */}
        <section id="about" className="py-16 lg:py-20 border-b border-[#E9ECEF] dark:border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#5E72E4] dark:text-[#8294F2]">
                  <strong>Operational Standards</strong>
                </p>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#344767] dark:text-white">
                  <strong>{cms.aboutHeadline}</strong>
                </h2>
                <p className="mt-4 text-sm sm:text-base font-normal text-[#67748E] dark:text-slate-200 leading-relaxed">
                  {cms.aboutSummary}
                </p>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="crystal-card crystal-hover rounded-2xl overflow-hidden">
                  <div className="crystal-card-header px-5 py-2.5">
                    <strong className="font-mono text-xs font-bold text-[#5E72E4] dark:text-[#8294F2]">
                      01. Packaging Continuity
                    </strong>
                  </div>
                  <div className="p-5">
                    <h3 className="text-base font-bold text-[#344767] dark:text-white">
                      <strong>Reusable Layout Blueprints</strong>
                    </h3>
                    <p className="mt-2 text-xs font-normal text-[#67748E] dark:text-slate-200 leading-relaxed">
                      Every new bag buyer receives an exact plate code, dimension specification, gusset geometry, and ink standard. Repeat orders launch straight from your archived blueprint.
                    </p>
                  </div>
                </div>

                <div className="crystal-card crystal-hover rounded-2xl overflow-hidden">
                  <div className="crystal-card-header px-5 py-2.5">
                    <strong className="font-mono text-xs font-bold text-[#11CDEF] dark:text-cyan-400">
                      02. Society Verification
                    </strong>
                  </div>
                  <div className="p-5">
                    <h3 className="text-base font-bold text-[#344767] dark:text-white">
                      <strong>Reconciled Allotment Ledgers</strong>
                    </h3>
                    <p className="mt-2 text-xs font-normal text-[#67748E] dark:text-slate-200 leading-relaxed">
                      Installment plans, down-payment IBFT slips, and transfer records are numbered and reconciled against approved society inventories.
                    </p>
                  </div>
                </div>

                <div className="crystal-card crystal-hover rounded-2xl overflow-hidden">
                  <div className="crystal-card-header px-5 py-2.5">
                    <strong className="font-mono text-xs font-bold text-[#5E72E4] dark:text-[#8294F2]">
                      03. 5-Axis Millwork
                    </strong>
                  </div>
                  <div className="p-5">
                    <h3 className="text-base font-bold text-[#344767] dark:text-white">
                      <strong>DXF-to-Installation Traceability</strong>
                    </h3>
                    <p className="mt-2 text-xs font-normal text-[#67748E] dark:text-slate-200 leading-relaxed">
                      Doors, uPVC casements, and wardrobes pass through CAD approval, robotic CNC nesting, kiln polish, crew fitment, and 12-month warranty coverage.
                    </p>
                  </div>
                </div>

                <div className="crystal-card crystal-hover rounded-2xl overflow-hidden">
                  <div className="crystal-card-header px-5 py-2.5">
                    <strong className="font-mono text-xs font-bold text-[#2DCE89] dark:text-emerald-400">
                      04. Direct Group Portal
                    </strong>
                  </div>
                  <div className="p-5">
                    <h3 className="text-base font-bold text-[#344767] dark:text-white">
                      <strong>Biometric Executive Oversight</strong>
                    </h3>
                    <p className="mt-2 text-xs font-normal text-[#67748E] dark:text-slate-200 leading-relaxed">
                      Authorized group leadership, managers, and joint-venture partners monitor production queues, approvals, and financials in real time via WebAuthn fingerprint login.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Client Testimonials */}
        {cms.showTestimonials && visibleTestimonials.length > 0 && (
          <section id="reviews" className="py-16 lg:py-20 bg-white dark:bg-[#111C44] border-b border-[#E9ECEF] dark:border-white/10">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#0d9488] dark:text-teal-400">
                  <strong>Client Perspectives</strong>
                </p>
                <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                  <strong>Trusted by Retail Chains, Architects & Property Buyers</strong>
                </h2>
              </div>

              <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
                {visibleTestimonials.map((item) => (
                  <blockquote
                    key={item.id}
                    className="crystal-card crystal-hover rounded-2xl p-6 flex flex-col justify-between"
                  >
                    <p className="text-sm font-normal text-slate-900 dark:text-slate-100 leading-relaxed">
                      “{item.quote}”
                    </p>
                    <footer className="mt-5 pt-4 border-t border-blue-100 dark:border-slate-700/80">
                      <strong className="block text-sm font-bold text-slate-950 dark:text-white">
                        {item.authorName}
                      </strong>
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {item.authorTitle} · {item.companyOrCity}
                      </p>
                    </footer>
                  </blockquote>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Interactive Lead Capture / Quote Inquiry & Contact Details */}
        <section id="quote-inquiry" className="py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
              <div className="lg:col-span-5 space-y-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#5E72E4] dark:text-[#8294F2]">
                    <strong>Direct Business Desk</strong>
                  </p>
                  <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#344767] dark:text-white">
                    <strong>Request a Formal Estimate or Site Visit</strong>
                  </h2>
                  <p className="mt-3 text-sm font-normal text-[#67748E] dark:text-slate-200 leading-relaxed">
                    Submit your plot preference, shopping bag dimensions, or architectural carpentry measurements. Requests route directly to the assigned unit desk and CRM queue.
                  </p>
                </div>

                <div className="crystal-card rounded-2xl p-5 space-y-4 text-sm text-[#344767] dark:text-slate-100">
                  <div className="flex items-start gap-3">
                    <Phone className="h-4 w-4 text-[#5E72E4] dark:text-[#8294F2] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-[#67748E] dark:text-slate-300 uppercase">Office & WhatsApp Desk</p>
                      <strong className="font-mono text-sm font-bold text-[#344767] dark:text-white">
                        {cms.contactPhone} · WhatsApp {cms.contactWhatsApp}
                      </strong>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Mail className="h-4 w-4 text-[#5E72E4] dark:text-[#8294F2] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-[#67748E] dark:text-slate-300 uppercase">Email</p>
                      <strong className="font-bold text-[#344767] dark:text-white">{cms.contactEmail}</strong>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="h-4 w-4 text-[#5E72E4] dark:text-[#8294F2] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-[#67748E] dark:text-slate-300 uppercase">Headquarters</p>
                      <p className="text-sm font-bold text-[#344767] dark:text-slate-100">{cms.officeAddress}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Clock className="h-4 w-4 text-[#5E72E4] dark:text-[#8294F2] shrink-0 mt-0.5" />
                    <div>
                      <p className="text-xs font-bold text-[#67748E] dark:text-slate-300 uppercase">Working Hours</p>
                      <p className="text-sm font-bold text-[#344767] dark:text-slate-100">{cms.businessHours}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="crystal-card rounded-2xl overflow-hidden">
                  <div className="px-6 py-3.5 border-b border-[#5E72E4]/30 bg-[#5E72E4] text-white">
                    <strong className="text-sm font-bold">Direct Business Quote & Estimate Desk</strong>
                  </div>
                  <div className="p-6 sm:p-8">
                    {!cms.inquiriesEnabled ? (
                      <div className="py-10 text-center space-y-2">
                        <p className="text-base font-bold text-[#344767] dark:text-white">
                          Online inquiry submissions are currently paused.
                        </p>
                        <p className="text-sm font-normal text-[#67748E] dark:text-slate-200">
                          Please contact us directly on {cms.contactPhone} or WhatsApp {cms.contactWhatsApp}.
                        </p>
                      </div>
                    ) : submittedRef ? (
                      <div role="status" className="py-8 space-y-4">
                        <div className="flex items-center gap-3 text-[#2DCE89] dark:text-emerald-400">
                          <CheckCircle2 className="h-6 w-6" />
                          <h3 className="text-lg font-bold text-[#344767] dark:text-white">
                            <strong>Quote Request Received</strong>
                          </h3>
                        </div>
                        <p className="text-sm font-normal text-[#67748E] dark:text-slate-100">
                          Your inquiry (Reference <strong className="font-mono font-bold">{submittedRef}</strong>) has been logged with our division team and Marketing CRM desk.
                        </p>
                        <button
                          type="button"
                          onClick={() => setSubmittedRef(null)}
                          className="crystal-btn rounded-lg border border-[#E9ECEF] dark:border-white/15 px-4 py-2 text-xs font-bold text-[#344767] dark:text-slate-100 hover:bg-[#F8F9FA] dark:hover:bg-white/10"
                        >
                          Submit Another Request
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleInquirySubmit} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label
                              htmlFor="inq-name"
                              className="block text-xs font-bold text-[#344767] dark:text-slate-100 mb-1"
                            >
                              Full Name *
                            </label>
                            <input
                              id="inq-name"
                              type="text"
                              required
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              placeholder="e.g. Tariq Mahmood"
                              className="w-full rounded-lg border border-[#E9ECEF] dark:border-white/15 bg-white dark:bg-[#0B173D] px-3 py-2 text-sm font-bold text-[#344767] dark:text-white placeholder:font-normal placeholder:text-[#8392AB] focus:border-[#5E72E4] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="inq-phone"
                              className="block text-xs font-bold text-[#344767] dark:text-slate-100 mb-1"
                            >
                              Phone / WhatsApp *
                            </label>
                            <input
                              id="inq-phone"
                              type="tel"
                              required
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="+92-300-1234567"
                              className="w-full rounded-lg border border-[#E9ECEF] dark:border-white/15 bg-white dark:bg-[#0B173D] px-3 py-2 text-sm font-bold text-[#344767] dark:text-white placeholder:font-normal placeholder:text-[#8392AB] focus:border-[#5E72E4] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label
                              htmlFor="inq-email"
                              className="block text-xs font-bold text-[#344767] dark:text-slate-100 mb-1"
                            >
                              Email Address (Optional)
                            </label>
                            <input
                              id="inq-email"
                              type="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="name@company.pk"
                              className="w-full rounded-lg border border-[#E9ECEF] dark:border-white/15 bg-white dark:bg-[#0B173D] px-3 py-2 text-sm font-bold text-[#344767] dark:text-white placeholder:font-normal placeholder:text-[#8392AB] focus:border-[#5E72E4] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="inq-division"
                              className="block text-xs font-bold text-[#344767] dark:text-slate-100 mb-1"
                            >
                              Business Division
                            </label>
                            <select
                              id="inq-division"
                              value={division}
                              onChange={(e) => setDivision(e.target.value as WebsiteInquiry['division'])}
                              className="w-full rounded-lg border border-[#E9ECEF] dark:border-white/15 bg-white dark:bg-[#0B173D] px-3 py-2 text-sm font-bold text-[#344767] dark:text-white focus:border-[#5E72E4] focus:outline-none"
                            >
                              <option value="Real Estate">Real Estate Dealership</option>
                              <option value="Property Marketing">Property Marketing & CRM</option>
                              <option value="Bag Factory">Shopping Bag Factory</option>
                              <option value="Carpenter CNC">Carpenter & CNC Joinery</option>
                              <option value="General Group">General Group Inquiry</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="inq-subject"
                            className="block text-xs font-bold text-[#344767] dark:text-slate-100 mb-1"
                          >
                            Subject / Item of Interest
                          </label>
                          <input
                            id="inq-subject"
                            type="text"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            placeholder="e.g. 15,000 Printed Kraft Bags / 10 Marla Plot / Ash Doors"
                            className="w-full rounded-lg border border-[#E9ECEF] dark:border-white/15 bg-white dark:bg-[#0B173D] px-3 py-2 text-sm font-bold text-[#344767] dark:text-white placeholder:font-normal placeholder:text-[#8392AB] focus:border-[#5E72E4] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor="inq-message"
                            className="block text-xs font-bold text-[#344767] dark:text-slate-100 mb-1"
                          >
                            Project Specifications or Questions *
                          </label>
                          <textarea
                            id="inq-message"
                            rows={4}
                            required
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            placeholder="Share dimensions, quantity, preferred society, or target timeline..."
                            className="w-full rounded-lg border border-[#E9ECEF] dark:border-white/15 bg-white dark:bg-[#0B173D] px-3 py-2 text-sm font-bold text-[#344767] dark:text-white placeholder:font-normal placeholder:text-[#8392AB] focus:border-[#5E72E4] focus:outline-none"
                          />
                        </div>

                        {formError && (
                          <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">
                            {formError}
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-4 pt-1">
                          <p className="text-xs font-bold text-[#67748E] dark:text-slate-200">
                            Routed straight to division supervisors & CRM desk.
                          </p>
                          <button
                            type="submit"
                            disabled={submitting}
                            className="crystal-btn inline-flex items-center gap-2 rounded-xl bg-[#5E72E4] hover:bg-[#324CDD] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60 transition-colors"
                          >
                            <Send className="h-4 w-4" />
                            <span>{submitting ? 'Sending...' : 'Send Quote Request'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Argon Navy Footer */}
      <footer className="border-t border-white/10 bg-[#051139] text-slate-100 py-8 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <strong className="font-display text-sm font-bold text-white">{brandName}</strong>
            <p className="mt-1 text-xs font-normal text-slate-300">{cms.footerNote}</p>
          </div>

          <div className="flex items-center gap-5 text-xs font-bold text-slate-200">
            <button
              type="button"
              onClick={() => scrollToSection('divisions')}
              className="water-link hover:text-white"
            >
              Divisions
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('showcase')}
              className="water-link hover:text-white"
            >
              Showcase
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('quote-inquiry')}
              className="water-link hover:text-white"
            >
              Contact
            </button>
            {isAuthenticatedSession && onReturnToErp ? (
              <button
                type="button"
                onClick={onReturnToErp}
                className="font-bold text-emerald-400 hover:underline"
              >
                Return to ERP
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenPortalLogin}
                className="font-bold text-blue-300 hover:underline"
              >
                Staff & Biometric Login
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
