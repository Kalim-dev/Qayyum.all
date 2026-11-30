import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  Globe,
  Inbox,
  Layers,
  MessageSquareQuote,
  Phone,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AppModule,
  CmsContent,
  CmsDivisionCard,
  CmsShowcaseItem,
  CmsTestimonial,
  GroupDatabase,
  UserRole,
  WebsiteInquiry,
} from '../types/erp';
import { DEFAULT_SITE_ASSETS } from '../utils/cms';
import { hasPermission } from '../utils/rbac';

interface CmsManagerModuleProps {
  db: GroupDatabase;
  role: UserRole;
  onSaveCms: (cms: CmsContent) => Promise<void>;
  onUpdateInquiryStatus: (id: string, status: WebsiteInquiry['status']) => Promise<void>;
  onOpenPublicPreview: () => void;
  onNavigateModule: (mod: AppModule) => void;
}

type CmsTab = 'hero' | 'divisions' | 'showcase' | 'trust' | 'contact' | 'inquiries';

const ASSET_PRESETS = [
  { label: 'Group Atrium Hero (16:9)', url: DEFAULT_SITE_ASSETS.hero },
  { label: 'Real Estate Boulevard (4:3)', url: DEFAULT_SITE_ASSETS.realEstate },
  { label: 'Shopping Bag Factory (4:3)', url: DEFAULT_SITE_ASSETS.bagFactory },
  { label: 'Carpenter CNC Workshop (4:3)', url: DEFAULT_SITE_ASSETS.carpenter },
];

export const CmsManagerModule: React.FC<CmsManagerModuleProps> = ({
  db,
  role,
  onSaveCms,
  onUpdateInquiryStatus,
  onOpenPublicPreview,
  onNavigateModule,
}) => {
  const canEdit = hasPermission(role, 'cms', 'edit');
  const [activeTab, setActiveTab] = useState<CmsTab>('hero');
  const [draft, setDraft] = useState<CmsContent>(db.cms);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');

  // Quick-add showcase item form state
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemDivision, setNewItemDivision] = useState<CmsShowcaseItem['division']>('Bag Factory');
  const [newItemSpec, setNewItemSpec] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemImage, setNewItemImage] = useState<string>(DEFAULT_SITE_ASSETS.bagFactory);

  // Quick-add testimonial state
  const [newTestQuote, setNewTestQuote] = useState('');
  const [newTestAuthor, setNewTestAuthor] = useState('');
  const [newTestTitle, setNewTestTitle] = useState('');
  const [newTestCity, setNewTestCity] = useState('');

  useEffect(() => {
    setDraft(db.cms);
    setDirty(false);
  }, [db.cms]);

  const updateDraft = (updater: (prev: CmsContent) => CmsContent) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
  };

  const handlePublish = async () => {
    setError('');
    setSaving(true);
    try {
      await onSaveCms(draft);
      setDirty(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddShowcase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemTitle.trim() || !newItemPrice.trim()) return;
    const item: CmsShowcaseItem = {
      id: `shw-${Date.now().toString(36)}`,
      division: newItemDivision,
      title: newItemTitle.trim(),
      specSummary: newItemSpec.trim() || 'Custom specification available on request',
      priceLabel: newItemPrice.trim(),
      imageUrl: newItemImage,
      featured: true,
      visible: true,
    };
    updateDraft((prev) => ({
      ...prev,
      showcaseItems: [item, ...prev.showcaseItems],
    }));
    setNewItemTitle('');
    setNewItemSpec('');
    setNewItemPrice('');
  };

  const handleAddTestimonial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTestQuote.trim() || !newTestAuthor.trim()) return;
    const item: CmsTestimonial = {
      id: `tst-${Date.now().toString(36)}`,
      quote: newTestQuote.trim(),
      authorName: newTestAuthor.trim(),
      authorTitle: newTestTitle.trim() || 'Verified Client',
      companyOrCity: newTestCity.trim() || 'Lahore',
      visible: true,
    };
    updateDraft((prev) => ({
      ...prev,
      testimonials: [item, ...prev.testimonials],
    }));
    setNewTestQuote('');
    setNewTestAuthor('');
    setNewTestTitle('');
    setNewTestCity('');
  };

  const newInquiriesCount = (db.websiteInquiries || []).filter((i) => i.status === 'New').length;

  const tabs: { id: CmsTab; label: string; badge?: number; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'hero', label: 'Hero & Visibility', Icon: Sparkles },
    { id: 'divisions', label: 'Business Divisions', Icon: Layers },
    { id: 'showcase', label: 'Catalog & Pricing', Icon: Globe },
    { id: 'trust', label: 'Metrics & Reviews', Icon: MessageSquareQuote },
    { id: 'contact', label: 'Contact & Footer', Icon: Phone },
    { id: 'inquiries', label: 'Website Inquiries', badge: newInquiriesCount, Icon: Inbox },
  ];

  return (
    <div className="space-y-6">
      {/* CMC Header */}
      <div className="crystal-card rounded-xl overflow-hidden">
        <div className="crystal-card-header px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-[#5E72E4] dark:text-sky-300" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              <strong>Website Content Management Center (CMC)</strong>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenPublicPreview}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3.5 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Preview Live Website</span>
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={handlePublish}
                disabled={saving}
                className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>
                  {saving
                    ? 'Publishing...'
                    : dirty
                      ? 'Save & Publish Changes *'
                      : 'Save & Publish Changes'}
                </span>
              </button>
            )}
          </div>
        </div>
        <div className="px-5 py-3">
          <p className="text-xs font-normal text-slate-700 dark:text-slate-300">
            Manage public marketing website headlines, business divisions, showcase catalog pricing, testimonials, and incoming client quote requests.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 dark:border-red-900 px-4 py-2.5 text-xs font-bold text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200/70 dark:border-slate-800/70 pb-3">
        {tabs.map(({ id, label, badge, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`crystal-btn inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold ${
                active
                  ? 'bg-[#5E72E4] text-white shadow-sm'
                  : 'crystal-card text-slate-800 dark:text-slate-200 hover:bg-white/90 dark:hover:bg-slate-800/80'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
              {typeof badge === 'number' && badge > 0 && (
                <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Hero & Visibility */}
      {activeTab === 'hero' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 crystal-card rounded-xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Hero Headline & Executive Positioning
            </h3>

            <div>
              <label htmlFor="cms-hero-kicker" className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                Hero Eyebrow Kicker
              </label>
              <input
                id="cms-hero-kicker"
                type="text"
                disabled={!canEdit}
                value={draft.heroKicker}
                onChange={(e) => updateDraft((p) => ({ ...p, heroKicker: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="cms-hero-title" className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                Main Hero Headline
              </label>
              <input
                id="cms-hero-title"
                type="text"
                disabled={!canEdit}
                value={draft.heroTitle}
                onChange={(e) => updateDraft((p) => ({ ...p, heroTitle: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-bold text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="cms-hero-subtitle" className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                Hero Subtitle Description
              </label>
              <textarea
                id="cms-hero-subtitle"
                rows={3}
                disabled={!canEdit}
                value={draft.heroSubtitle}
                onChange={(e) => updateDraft((p) => ({ ...p, heroSubtitle: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cms-cta-primary" className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Primary CTA Label
                </label>
                <input
                  id="cms-cta-primary"
                  type="text"
                  disabled={!canEdit}
                  value={draft.heroPrimaryCtaLabel}
                  onChange={(e) => updateDraft((p) => ({ ...p, heroPrimaryCtaLabel: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
                />
              </div>
              <div>
                <label htmlFor="cms-cta-secondary" className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Secondary CTA Label
                </label>
                <input
                  id="cms-cta-secondary"
                  type="text"
                  disabled={!canEdit}
                  value={draft.heroSecondaryCtaLabel}
                  onChange={(e) => updateDraft((p) => ({ ...p, heroSecondaryCtaLabel: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
              <div>
                <label htmlFor="cms-hero-image-preset" className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Hero Banner Image Preset
                </label>
                <select
                  id="cms-hero-image-preset"
                  disabled={!canEdit}
                  value={ASSET_PRESETS.some((p) => p.url === draft.heroImageUrl) ? draft.heroImageUrl : ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      updateDraft((p) => ({ ...p, heroImageUrl: e.target.value }));
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                >
                  {ASSET_PRESETS.map((preset) => (
                    <option key={preset.url} value={preset.url}>
                      {preset.label}
                    </option>
                  ))}
                  <option value="">Custom HTTPS URL</option>
                </select>
              </div>
              <div>
                <label htmlFor="cms-hero-image-url" className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Hero Image Path / HTTPS URL
                </label>
                <input
                  id="cms-hero-image-url"
                  type="text"
                  disabled={!canEdit}
                  value={draft.heroImageUrl}
                  onChange={(e) => updateDraft((p) => ({ ...p, heroImageUrl: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-mono font-normal"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Standards & Group Narrative
              </h4>
              <input
                type="text"
                aria-label="Standards Headline"
                disabled={!canEdit}
                value={draft.aboutHeadline}
                onChange={(e) => updateDraft((p) => ({ ...p, aboutHeadline: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-bold"
              />
              <textarea
                rows={3}
                aria-label="Standards Summary"
                disabled={!canEdit}
                value={draft.aboutSummary}
                onChange={(e) => updateDraft((p) => ({ ...p, aboutSummary: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
              />
            </div>
          </div>

          <div className="lg:col-span-4 space-y-4">
            <div className="crystal-card rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Public Section Toggles
              </h3>
              {(
                [
                  { key: 'showDivisions', label: 'Show Business Divisions Section' },
                  { key: 'showShowcase', label: 'Show Offerings & Pricing Catalog' },
                  { key: 'showTestimonials', label: 'Show Client Testimonials' },
                  { key: 'showLiveInventoryStats', label: 'Show Live Plot & Blueprint Counts' },
                  { key: 'inquiriesEnabled', label: 'Enable Public Quote Form Submissions' },
                ] as { key: keyof CmsContent; label: string }[]
              ).map((toggle) => {
                const enabled = Boolean(draft[toggle.key]);
                return (
                  <label
                    key={toggle.key}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 px-3.5 py-2.5 text-xs font-bold cursor-pointer hover:bg-white/60 dark:hover:bg-slate-900/60"
                  >
                    <span className="text-slate-700 dark:text-slate-200">{toggle.label}</span>
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={enabled}
                      onChange={(e) =>
                        updateDraft((p) => ({ ...p, [toggle.key]: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#059669]"
                    />
                  </label>
                );
              })}
            </div>

            <div className="crystal-card rounded-xl p-5">
              <p className="text-xs font-bold text-slate-500 uppercase mb-2">Hero Preview</p>
              <img
                src={draft.heroImageUrl || DEFAULT_SITE_ASSETS.hero}
                alt="Hero visual preview"
                className="w-full h-36 object-cover rounded-lg border border-slate-200/80 dark:border-slate-800/80"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Business Divisions */}
      {activeTab === 'divisions' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {draft.divisions.map((div, idx) => (
            <div
              key={div.id}
              className="crystal-card crystal-hover rounded-xl p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[#059669] dark:text-emerald-400">
                  Division {div.numberLabel}
                </span>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      divisions: p.divisions.map((item, i) =>
                        i === idx ? { ...item, visible: !item.visible } : item
                      ),
                    }))
                  }
                  className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200/80 dark:border-slate-700/80 px-2 py-1 text-[11px] font-bold"
                >
                  {div.visible ? <Eye className="h-3 w-3 text-[#059669]" /> : <EyeOff className="h-3 w-3 text-slate-400" />}
                  <span>{div.visible ? 'Visible' : 'Hidden'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  aria-label={`Division ${div.numberLabel} title`}
                  disabled={!canEdit}
                  value={div.title}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      divisions: p.divisions.map((item, i) =>
                        i === idx ? { ...item, title: e.target.value } : item
                      ),
                    }))
                  }
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-1.5 text-sm font-bold"
                />
                <input
                  type="text"
                  aria-label={`Division ${div.numberLabel} subtitle`}
                  disabled={!canEdit}
                  value={div.subtitle}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      divisions: p.divisions.map((item, i) =>
                        i === idx ? { ...item, subtitle: e.target.value } : item
                      ),
                    }))
                  }
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-1.5 text-xs font-normal"
                />
              </div>

              <textarea
                rows={3}
                aria-label={`Division ${div.numberLabel} summary`}
                disabled={!canEdit}
                value={div.summary}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    divisions: p.divisions.map((item, i) =>
                      i === idx ? { ...item, summary: e.target.value } : item
                    ),
                  }))
                }
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
              />

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Key Highlights (one per line)
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={div.highlights.join('\n')}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      divisions: p.divisions.map((item, i) =>
                        i === idx
                          ? { ...item, highlights: e.target.value.split('\n').filter(Boolean) }
                          : item
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-1.5 text-xs font-normal"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  aria-label={`Division ${div.numberLabel} button label`}
                  disabled={!canEdit}
                  value={div.ctaLabel}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      divisions: p.divisions.map((item, i) =>
                        i === idx ? { ...item, ctaLabel: e.target.value } : item
                      ),
                    }))
                  }
                  placeholder="CTA Label"
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-1.5 text-xs font-normal"
                />
                <select
                  aria-label={`Division ${div.numberLabel} image`}
                  disabled={!canEdit}
                  value={div.imageUrl}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      divisions: p.divisions.map((item, i) =>
                        i === idx ? { ...item, imageUrl: e.target.value } : item
                      ),
                    }))
                  }
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-2.5 py-1.5 text-xs font-normal"
                >
                  {ASSET_PRESETS.map((preset) => (
                    <option key={preset.url} value={preset.url}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Showcase Catalog */}
      {activeTab === 'showcase' && (
        <div className="space-y-6">
          {canEdit && (
            <form
              onSubmit={handleAddShowcase}
              className="crystal-card rounded-xl p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Add Featured Website Listing / Product
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <select
                  value={newItemDivision}
                  onChange={(e) => setNewItemDivision(e.target.value as CmsShowcaseItem['division'])}
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                >
                  <option value="Real Estate">Real Estate</option>
                  <option value="Bag Factory">Bag Factory</option>
                  <option value="Carpenter CNC">Carpenter CNC</option>
                  <option value="Property Marketing">Property Marketing</option>
                </select>
                <input
                  type="text"
                  required
                  value={newItemTitle}
                  onChange={(e) => setNewItemTitle(e.target.value)}
                  placeholder="Listing title (e.g. 5 Marla Plot)"
                  className="lg:col-span-2 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                />
                <input
                  type="text"
                  required
                  value={newItemPrice}
                  onChange={(e) => setNewItemPrice(e.target.value)}
                  placeholder="Price (e.g. PKR 45 / unit)"
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                />
                <select
                  value={newItemImage}
                  onChange={(e) => setNewItemImage(e.target.value)}
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                >
                  {ASSET_PRESETS.map((p) => (
                    <option key={p.url} value={p.url}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={newItemSpec}
                  onChange={(e) => setNewItemSpec(e.target.value)}
                  placeholder="Specification highlights (dimensions, GSM, location, payment plan)"
                  className="flex-1 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                />
                <button
                  type="submit"
                  className="crystal-btn inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-4 py-2 text-xs font-bold text-white shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Listing</span>
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {draft.showcaseItems.map((item, idx) => (
              <div
                key={item.id}
                className="crystal-card crystal-hover rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                    {item.division}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          showcaseItems: p.showcaseItems.map((s, i) =>
                            i === idx ? { ...s, visible: !s.visible } : s
                          ),
                        }))
                      }
                      className="crystal-btn rounded-md border border-slate-200/80 dark:border-slate-700/80 px-2 py-1 text-[11px] font-bold"
                    >
                      {item.visible ? 'Visible' : 'Hidden'}
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            showcaseItems: p.showcaseItems.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1 text-red-500 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={item.title}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      showcaseItems: p.showcaseItems.map((s, i) =>
                        i === idx ? { ...s, title: e.target.value } : s
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-1.5 text-sm font-bold"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={item.priceLabel}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        showcaseItems: p.showcaseItems.map((s, i) =>
                          i === idx ? { ...s, priceLabel: e.target.value } : s
                        ),
                      }))
                    }
                    className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-1.5 text-xs font-mono font-bold"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={item.specSummary}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        showcaseItems: p.showcaseItems.map((s, i) =>
                          i === idx ? { ...s, specSummary: e.target.value } : s
                        ),
                      }))
                    }
                    className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-1.5 text-xs font-normal"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Metrics & Testimonials */}
      {activeTab === 'trust' && (
        <div className="space-y-6">
          <div className="crystal-card rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Proof Metrics Row (Displayed Below Hero)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {draft.metrics.map((metric, idx) => (
                <div
                  key={metric.id}
                  className="crystal-card crystal-hover rounded-xl p-3 space-y-2"
                >
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={metric.value}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        metrics: p.metrics.map((m, i) =>
                          i === idx ? { ...m, value: e.target.value } : m
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-2.5 py-1.5 text-sm font-bold font-mono"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={metric.label}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        metrics: p.metrics.map((m, i) =>
                          i === idx ? { ...m, label: e.target.value } : m
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-2.5 py-1 text-xs font-bold"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={metric.detail}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        metrics: p.metrics.map((m, i) =>
                          i === idx ? { ...m, detail: e.target.value } : m
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-2.5 py-1 text-[11px] font-normal"
                  />
                </div>
              ))}
            </div>
          </div>

          {canEdit && (
            <form
              onSubmit={handleAddTestimonial}
              className="crystal-card rounded-xl p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Add Client Testimonial
              </h3>
              <textarea
                rows={2}
                required
                value={newTestQuote}
                onChange={(e) => setNewTestQuote(e.target.value)}
                placeholder="Client feedback quote..."
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
              />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={newTestAuthor}
                  onChange={(e) => setNewTestAuthor(e.target.value)}
                  placeholder="Author name"
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                />
                <input
                  type="text"
                  value={newTestTitle}
                  onChange={(e) => setNewTestTitle(e.target.value)}
                  placeholder="Role / Designation"
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                />
                <input
                  type="text"
                  value={newTestCity}
                  onChange={(e) => setNewTestCity(e.target.value)}
                  placeholder="Company or City"
                  className="rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
                />
                <button
                  type="submit"
                  className="crystal-btn inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-4 py-2 text-xs font-bold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Review</span>
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {draft.testimonials.map((t, idx) => (
              <div
                key={t.id}
                className="crystal-card crystal-hover rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{t.authorName}</span>
                  {canEdit && (
                    <button
                      type="button"
                      aria-label={`Delete review by ${t.authorName}`}
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          testimonials: p.testimonials.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1 text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={t.quote}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      testimonials: p.testimonials.map((item, i) =>
                        i === idx ? { ...item, quote: e.target.value } : item
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-2.5 py-1.5 text-xs font-normal"
                />
                <input
                  type="text"
                  disabled={!canEdit}
                  value={t.companyOrCity}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      testimonials: p.testimonials.map((item, i) =>
                        i === idx ? { ...item, companyOrCity: e.target.value } : item
                      ),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-2.5 py-1 text-xs font-normal"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Contact & Footer */}
      {activeTab === 'contact' && (
        <div className="crystal-card rounded-xl p-6 max-w-3xl space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Public Contact Desk & Footer Copy
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                Office Phone
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={draft.contactPhone}
                onChange={(e) => updateDraft((p) => ({ ...p, contactPhone: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                WhatsApp Number
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={draft.contactWhatsApp}
                onChange={(e) => updateDraft((p) => ({ ...p, contactWhatsApp: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                disabled={!canEdit}
                value={draft.contactEmail}
                onChange={(e) => updateDraft((p) => ({ ...p, contactEmail: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                Working Hours
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={draft.businessHours}
                onChange={(e) => updateDraft((p) => ({ ...p, businessHours: e.target.value }))}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
              Head Office Address
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.officeAddress}
              onChange={(e) => updateDraft((p) => ({ ...p, officeAddress: e.target.value }))}
              className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
              Footer Statement
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={draft.footerNote}
              onChange={(e) => updateDraft((p) => ({ ...p, footerNote: e.target.value }))}
              className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-sm font-normal"
            />
          </div>
        </div>
      )}

      {/* Tab 6: Website Inquiries Queue */}
      {activeTab === 'inquiries' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-normal text-slate-600 dark:text-slate-400">
              All public website quote requests are automatically synced to Property Marketing CRM leads as well.
            </p>
            <button
              type="button"
              onClick={() => onNavigateModule('marketing')}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800"
            >
              <span>Open CRM Pipeline</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="crystal-card rounded-xl overflow-hidden">
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {(db.websiteInquiries || []).length === 0 ? (
                <p className="p-8 text-center text-xs font-normal text-slate-500">No website inquiries yet.</p>
              ) : (
                (db.websiteInquiries || []).map((inq) => (
                  <div
                    key={inq.id}
                    className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {inq.name}
                        </span>
                        <span className="text-xs font-mono font-normal text-slate-500">{inq.phone}</span>
                        {inq.email && <span className="text-xs font-normal text-slate-500">· {inq.email}</span>}
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            inq.status === 'New'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                              : inq.status === 'Contacted'
                                ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                          }`}
                        >
                          {inq.status}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#059669] dark:text-emerald-400">
                        {inq.division} · {inq.subject}
                      </p>
                      <p className="text-xs font-normal text-slate-600 dark:text-slate-300">{inq.message}</p>
                      <p className="text-[11px] font-normal text-slate-400">Submitted {inq.createdAt}</p>
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-2 shrink-0">
                        {(['New', 'Contacted', 'Converted'] as WebsiteInquiry['status'][]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => onUpdateInquiryStatus(inq.id, st)}
                            className={`crystal-btn rounded-lg px-2.5 py-1.5 text-xs font-bold border ${
                              inq.status === st
                                ? 'bg-[#5E72E4] text-white border-[#5E72E4]'
                                : 'border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            {st === 'Converted' && <CheckCircle2 className="inline h-3 w-3 mr-1" />}
                            {st}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
