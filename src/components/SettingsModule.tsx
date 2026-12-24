import React, { useState } from 'react';
import { Check, ImagePlus, Pencil, Plus, Power, Trash2, X } from 'lucide-react';
import type { CategoryScope, GroupDatabase, GroupSettings, UserRole } from '../types/erp';

interface SettingsModuleProps {
  db: GroupDatabase;
  role: UserRole;
  onSaveSettings: (payload: Partial<GroupSettings>) => Promise<void>;
  onAddCategory: (payload: { scope: CategoryScope; name: string }) => Promise<void>;
  onUpdateCategory: (id: string, payload: { name?: string; active?: boolean }) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
}

const SCOPES: CategoryScope[] = ['Expense', 'Income', 'Bag Product', 'Carpenter Design', 'Inventory'];

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  db,
  role,
  onSaveSettings,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
}) => {
  const s = db.settings;
  const [brandName, setBrandName] = useState(s.brandName);
  const [brandTagline, setBrandTagline] = useState(s.brandTagline);
  const [logoDataUrl, setLogoDataUrl] = useState(s.logoDataUrl || '');
  const [primaryAccent, setPrimaryAccent] = useState<GroupSettings['primaryAccent']>(s.primaryAccent);
  const [currencyLabel, setCurrencyLabel] = useState(s.currencyLabel);
  const [taxRatePct, setTaxRatePct] = useState(String(s.taxRatePct));
  const [approvalThresholdPkr, setApprovalThresholdPkr] = useState(String(s.approvalThresholdPkr));
  const [defaultLanguage, setDefaultLanguage] = useState<'en' | 'ur'>(s.defaultLanguage);
  const [defaultHijriCalendar, setDefaultHijriCalendar] = useState(s.defaultHijriCalendar);
  const [allowOverlappingCncSessions, setAllowOverlappingCncSessions] = useState(
    Boolean(s.allowOverlappingCncSessions)
  );
  const [invoiceFooterNote, setInvoiceFooterNote] = useState(s.invoiceFooterNote);

  const [scopeFilter, setScopeFilter] = useState<'All' | CategoryScope>('All');
  const [newScope, setNewScope] = useState<CategoryScope>('Expense');
  const [newCatName, setNewCatName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [catError, setCatError] = useState('');
  const [logoError, setLogoError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const canEdit = role === 'owner';

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLogoError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setLogoError('Please upload a PNG, JPEG, or WebP logo image.');
      return;
    }
    if (file.size > 480 * 1024) {
      setLogoError('Logo image must be smaller than 480 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveSettings({
        brandName,
        brandTagline,
        logoDataUrl,
        primaryAccent,
        currencyLabel,
        taxRatePct: Number(taxRatePct) || 0,
        approvalThresholdPkr: Number(approvalThresholdPkr) || 50000,
        defaultLanguage,
        defaultHijriCalendar,
        allowOverlappingCncSessions,
        invoiceFooterNote,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !newCatName.trim()) return;
    setCatError('');
    try {
      await onAddCategory({ scope: newScope, name: newCatName.trim() });
      setNewCatName('');
    } catch (err) {
      setCatError((err as Error).message);
    }
  };

  const handleSaveRename = async (id: string) => {
    if (!canEdit || !editingCatName.trim()) return;
    setCatError('');
    try {
      await onUpdateCategory(id, { name: editingCatName.trim() });
      setEditingCatId(null);
      setEditingCatName('');
    } catch (err) {
      setCatError((err as Error).message);
    }
  };

  const visibleCategories =
    scopeFilter === 'All'
      ? s.categories
      : s.categories.filter((c) => c.scope === scopeFilter);

  return (
    <div className="space-y-6">
      {/* Brand Identity & Financial Settings */}
      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="crystal-card rounded-xl overflow-hidden">
          <div className="crystal-card-header px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              <strong>Brand Identity & Logo</strong>
            </h2>
            <p className="text-xs font-normal text-slate-600 dark:text-slate-400 mt-0.5">
              Customize group brand name, tagline, and company logo shown in the workspace header, payslips, and factory invoices.
            </p>
          </div>
          <div className="p-5 space-y-4">

          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/75 dark:bg-slate-950/75 flex items-center justify-center overflow-hidden shrink-0">
              {logoDataUrl ? (
                <img
                  src={logoDataUrl}
                  alt={`${brandName} logo`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-xs font-bold font-mono text-slate-400">
                  {brandName.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <label className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 text-xs font-bold cursor-pointer hover:bg-white dark:hover:bg-slate-800">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Upload Logo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!canEdit}
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>
                {logoDataUrl && canEdit && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl('')}
                    className="crystal-btn inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-900 px-2.5 py-1.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <X className="h-3 w-3" />
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] font-normal text-slate-500">PNG, JPEG, or WebP up to 480 KB.</p>
              {logoError && <p className="text-[11px] font-bold text-red-600">{logoError}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="set-brand-name" className="block text-xs font-bold mb-1">
              Group Brand Name
            </label>
            <input
              id="set-brand-name"
              type="text"
              required
              disabled={!canEdit}
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
            />
          </div>

          <div>
            <label htmlFor="set-brand-tag" className="block text-xs font-bold mb-1">
              Tagline / Header Subtitle
            </label>
            <input
              id="set-brand-tag"
              type="text"
              disabled={!canEdit}
              value={brandTagline}
              onChange={(e) => setBrandTagline(e.target.value)}
              className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
            />
          </div>

          <div>
            <span className="block text-xs font-bold mb-1.5">Primary Accent Theme</span>
            <div className="grid grid-cols-4 gap-2">
              {(['emerald', 'slate', 'blue', 'amber'] as const).map((acc) => (
                <button
                  key={acc}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setPrimaryAccent(acc)}
                  className={`crystal-btn rounded-lg border px-2.5 py-1.5 text-xs capitalize font-bold ${
                    primaryAccent === acc
                      ? 'border-[#4F46E5] bg-[#4F46E5]/10 text-[#4F46E5] dark:text-sky-300'
                      : 'border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-300'
                  }`}
                >
                  {acc}
                </button>
              ))}
            </div>
          </div>
          </div>
        </div>

        <div className="crystal-card rounded-xl overflow-hidden">
          <div className="crystal-card-header px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              <strong>Financial & Operations Settings</strong>
            </h2>
            <p className="text-xs font-normal text-slate-600 dark:text-slate-400 mt-0.5">
              Default currency formatting, expense auto-approval threshold, tax rate, and invoice footer.
            </p>
          </div>
          <div className="p-5 space-y-4">

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="set-currency" className="block text-xs font-bold mb-1">
                Currency Label
              </label>
              <input
                id="set-currency"
                type="text"
                disabled={!canEdit}
                value={currencyLabel}
                onChange={(e) => setCurrencyLabel(e.target.value)}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-mono font-normal"
              />
            </div>
            <div>
              <label htmlFor="set-tax" className="block text-xs font-bold mb-1">
                Default Tax %
              </label>
              <input
                id="set-tax"
                type="number"
                min={0}
                max={35}
                step="0.5"
                disabled={!canEdit}
                value={taxRatePct}
                onChange={(e) => setTaxRatePct(e.target.value)}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-mono font-normal"
              />
            </div>
            <div>
              <label htmlFor="set-threshold" className="block text-xs font-bold mb-1">
                Approval Limit
              </label>
              <input
                id="set-threshold"
                type="number"
                min={1000}
                disabled={!canEdit}
                value={approvalThresholdPkr}
                onChange={(e) => setApprovalThresholdPkr(e.target.value)}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-mono font-normal"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-lang" className="block text-xs font-bold mb-1">
                Default Language
              </label>
              <select
                id="set-lang"
                disabled={!canEdit}
                value={defaultLanguage}
                onChange={(e) => setDefaultLanguage(e.target.value as 'en' | 'ur')}
                className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
              >
                <option value="en">English (LTR)</option>
                <option value="ur">Urdu (RTL)</option>
              </select>
            </div>
            <div className="space-y-2 pb-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={defaultHijriCalendar}
                  onChange={(e) => setDefaultHijriCalendar(e.target.checked)}
                />
                Show Hijri Dates by Default
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={allowOverlappingCncSessions}
                  onChange={(e) => setAllowOverlappingCncSessions(e.target.checked)}
                />
                Allow Overlapping Live CNC Sessions on Same Machine
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="set-footer" className="block text-xs font-bold mb-1">
              Invoice & Challan Footer Note
            </label>
            <textarea
              id="set-footer"
              rows={2}
              disabled={!canEdit}
              value={invoiceFooterNote}
              onChange={(e) => setInvoiceFooterNote(e.target.value)}
              className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-950/85 px-3 py-2 text-xs font-normal"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#047857] dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                Settings saved
              </span>
            )}
            {canEdit && (
              <button
                type="submit"
                disabled={saving}
                className="crystal-btn rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Brand & System Settings'}
              </button>
            )}
          </div>
          </div>
        </div>
      </form>

      {/* Categories Manager */}
      <div className="crystal-card rounded-xl overflow-hidden">
        <div className="crystal-card-header px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              <strong>System Categories Manager ({s.categories.length})</strong>
            </h2>
            <p className="text-xs font-normal text-slate-600 dark:text-slate-400 mt-0.5">
              Add or organize categories used across Expenses, Incomes, Bag Products, Carpenter Designs, and Inventory.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', ...SCOPES] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setScopeFilter(sc)}
                className={`crystal-btn rounded-lg px-2.5 py-1 text-xs font-bold ${
                  scopeFilter === sc
                    ? 'bg-[#4F46E5] text-white shadow-sm'
                    : 'crystal-card text-slate-800 dark:text-slate-200'
                }`}
              >
                {sc}
              </button>
            ))}
          </div>
        </div>
        <div className="p-5 space-y-4">

        {canEdit && (
          <form onSubmit={handleAddCat} className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Category scope"
              value={newScope}
              onChange={(e) => setNewScope(e.target.value as CategoryScope)}
              className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-3 py-2 text-xs font-bold"
            >
              {SCOPES.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="New category name (e.g. Packaging & Freight)"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="flex-1 min-w-[220px] rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-white/85 dark:bg-slate-900/85 px-3 py-2 text-xs font-normal"
            />
            <button
              type="submit"
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Category
            </button>
          </form>
        )}

        {catError && <p className="text-xs font-bold text-red-600">{catError}</p>}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visibleCategories.map((cat) => {
            const isActive = cat.active !== false;
            const isEditing = editingCatId === cat.id;
            return (
              <div
                key={cat.id}
                className={`crystal-card crystal-hover flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 ${
                  !isActive ? 'opacity-60' : ''
                }`}
              >
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        aria-label={`Rename category ${cat.name}`}
                        value={editingCatName}
                        onChange={(e) => setEditingCatName(e.target.value)}
                        className="w-full rounded border border-[#4F46E5] bg-white dark:bg-slate-950 px-2 py-1 text-xs font-bold"
                      />
                      <button
                        type="button"
                        aria-label="Save category rename"
                        onClick={() => handleSaveRename(cat.id)}
                        className="p-1 text-[#047857] hover:text-emerald-700"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Cancel category rename"
                        onClick={() => {
                          setEditingCatId(null);
                          setEditingCatName('');
                        }}
                        className="p-1 text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {cat.name}
                        </p>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                            isActive
                              ? 'bg-emerald-600/10 text-[#047857] dark:text-emerald-400'
                              : 'bg-slate-200/80 dark:bg-slate-800 text-slate-500'
                          }`}
                        >
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-[11px] font-normal text-slate-500">{cat.scope}</p>
                    </>
                  )}
                </div>
                {canEdit && !isEditing && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Rename category ${cat.name}`}
                      title="Rename category"
                      onClick={() => {
                        setEditingCatId(cat.id);
                        setEditingCatName(cat.name);
                        setCatError('');
                      }}
                      className="p-1.5 text-slate-400 hover:text-[#4F46E5] dark:hover:text-sky-400"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`${isActive ? 'Deactivate' : 'Activate'} category ${cat.name}`}
                      title={isActive ? 'Mark Inactive' : 'Mark Active'}
                      onClick={() => onUpdateCategory(cat.id, { active: !isActive })}
                      className={`p-1.5 ${
                        isActive
                          ? 'text-[#047857] hover:text-amber-600'
                          : 'text-slate-400 hover:text-[#047857]'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete category ${cat.name}`}
                      onClick={() => onDeleteCategory(cat.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
};
