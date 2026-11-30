import React, { useState } from 'react';
import { MessageSquare, Plus, Share2 } from 'lucide-react';
import type { GroupDatabase, LeadStage, UserRole } from '../types/erp';
import { formatDateLocalized, formatPKR } from '../utils/finance';

interface MarketingCrmModuleProps {
  db: GroupDatabase;
  hijri: boolean;
  role: UserRole;
  onCreateLead: (payload: {
    name: string;
    phone: string;
    source: string;
    interestedSociety: string;
    preferredSize: string;
    budget: number;
    notes: string;
    allowDuplicate?: boolean;
  }) => Promise<void>;
  onUpdateLeadStage: (leadId: string, stage: LeadStage) => Promise<void>;
  onSendMessage: (recipient: string, message: string) => Promise<void>;
  onCreateCampaign: (payload: { name: string; channel: string; budget: number }) => Promise<void>;
  onBroadcast: (payload: { channel: 'WhatsApp' | 'SMS'; stage: string; message: string }) => Promise<number>;
}

const STAGES: LeadStage[] = ['New', 'Contacted', 'Interested', 'Site Visit', 'Negotiation', 'Booked', 'Lost'];

export const MarketingCrmModule: React.FC<MarketingCrmModuleProps> = ({
  db,
  hijri,
  role,
  onCreateLead,
  onUpdateLeadStage,
  onSendMessage,
  onCreateCampaign,
  onBroadcast,
}) => {
  const [tab, setTab] = useState<'pipeline' | 'campaigns' | 'library'>('pipeline');
  const [showAdd, setShowAdd] = useState(false);
  const [showCampaignModal, setShowCampaignModal] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);

  const [cmpName, setCmpName] = useState('');
  const [cmpChannel, setCmpChannel] = useState('Meta Ads');
  const [cmpBudget, setCmpBudget] = useState('250000');

  const [bcChannel, setBcChannel] = useState<'WhatsApp' | 'SMS'>('WhatsApp');
  const [bcStage, setBcStage] = useState<string>('Interested');
  const [bcMsg, setBcMsg] = useState('Assalam-o-Alaikum, special weekend booking discount is open across our verified societies. Reply to schedule a site tour.');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('Meta Ads');
  const [society, setSociety] = useState(db.societies[0]?.name || 'Bahria Town Phase 8 Extension');
  const [size, setSize] = useState('10 Marla');
  const [budget, setBudget] = useState('12500000');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [duplicateDetected, setDuplicateDetected] = useState(false);

  const canEdit = ['owner', 'manager', 'agent'].includes(role);

  const handleSubmitLead = async (e: React.FormEvent, allowDuplicate = false) => {
    e.preventDefault();
    setError('');
    try {
      await onCreateLead({
        name,
        phone,
        source,
        interestedSociety: society,
        preferredSize: size,
        budget: Number(budget) || 10000000,
        notes,
        allowDuplicate,
      });
      setShowAdd(false);
      setDuplicateDetected(false);
      setName('');
      setPhone('');
      setNotes('');
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      if (msg.toLowerCase().includes('duplicate')) {
        setDuplicateDetected(true);
      }
    }
  };

  return (
    <div className="space-y-5">
      <div className="crystal-card rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex flex-wrap items-center rounded-xl bg-[#F8F9FA] dark:bg-[#0B173D] border border-[#E9ECEF] dark:border-white/10 p-1 gap-1">
          {(
            [
              ['pipeline', `Lead Pipeline (${db.leads.length})`],
              ['campaigns', `Campaign ROI (${db.campaigns.length})`],
              ['library', 'Marketing Assets'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                tab === key
                  ? 'crystal-btn bg-[#5E72E4] text-white shadow-xs'
                  : 'text-[#344767] dark:text-slate-200 hover:bg-white dark:hover:bg-white/10'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBroadcastModal(true)}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/40 bg-[#059669] hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white whitespace-nowrap shadow-sm"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Bulk Broadcast
            </button>
            <button
              type="button"
              onClick={() => setShowCampaignModal(true)}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-300/80 dark:border-slate-700 bg-white/85 dark:bg-slate-900/85 px-3 py-2 text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Launch Campaign
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="crystal-btn inline-flex items-center gap-1.5 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              Capture New Lead
            </button>
          </div>
        )}
      </div>

      {tab === 'pipeline' && (
        <div className="crystal-card overflow-x-auto rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="crystal-card-header text-slate-800 dark:text-slate-100 font-bold">
              <tr>
                <th className="px-4 py-3 font-bold">Lead & Source</th>
                <th className="px-4 py-3 font-bold">Interest & Budget</th>
                <th className="px-4 py-3 font-bold">Assigned Agent</th>
                <th className="px-4 py-3 font-bold">Follow-Up</th>
                <th className="px-4 py-3 font-bold">Pipeline Stage</th>
                <th className="px-4 py-3 font-bold text-right">WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 font-normal">
              {db.leads.map((lead) => (
                <tr key={lead.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/30 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-bold text-slate-900 dark:text-white">{lead.name}</p>
                    <p className="text-[11px] font-normal text-slate-500 font-mono">
                      {lead.phone} · {lead.source} · Score {lead.score}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                    {lead.interestedSociety} ({lead.preferredSize})
                    <span className="block font-mono text-[11px] text-slate-500">
                      Budget: {formatPKR(lead.budget, true)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                    {lead.assignedAgentName}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                    {formatDateLocalized(lead.nextFollowUp, hijri)}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Stage for ${lead.name}`}
                      value={lead.stage}
                      disabled={!canEdit}
                      onChange={(e) => onUpdateLeadStage(lead.id, e.target.value as LeadStage)}
                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-bold text-slate-800 dark:text-slate-200"
                    >
                      {STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        onSendMessage(
                          lead.phone,
                          `Assalam-o-Alaikum ${lead.name}, sharing latest ${lead.preferredSize} options in ${lead.interestedSociety}.`
                        )
                      }
                      className="crystal-btn inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <MessageSquare className="h-3 w-3" />
                      Send Template
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'campaigns' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {db.campaigns.map((cmp) => {
            const cpl = cmp.leadsCount > 0 ? Math.round(cmp.spend / cmp.leadsCount) : 0;
            const roiPct = cmp.spend > 0 ? Math.round(((cmp.revenueGenerated - cmp.spend) / cmp.spend) * 100) : 0;
            return (
              <div
                key={cmp.id}
                className="crystal-card crystal-hover rounded-xl p-5"
              >
                <p className="text-xs font-mono font-normal text-slate-500">{cmp.channel}</p>
                <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-white">{cmp.name}</h3>
                <div className="mt-4 space-y-2 text-xs font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="font-sans font-normal text-slate-500">Spend / Budget</span>
                    <span className="font-bold">
                      {formatPKR(cmp.spend, true)} / {formatPKR(cmp.budget, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans font-normal text-slate-500">Leads · Bookings</span>
                    <span className="font-bold">
                      {cmp.leadsCount} · {cmp.bookingsCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans font-normal text-slate-500">Cost Per Lead (CPL)</span>
                    <span className="font-bold">{formatPKR(cpl)}</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200/70 dark:border-slate-800 pt-2">
                    <span className="font-sans font-normal text-slate-500">Campaign ROI</span>
                    <span className="font-bold text-[#059669] dark:text-emerald-400">
                      +{roiPct}%
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'library' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {db.societies.flatMap((soc) =>
            soc.documents.map((doc) => (
              <div
                key={`${soc.id}-${doc.name}`}
                className="crystal-card crystal-hover rounded-xl p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <p className="text-xs font-normal text-slate-500">{soc.name}</p>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">{doc.name}</h4>
                  <p className="text-[11px] font-mono font-normal text-slate-400">
                    {doc.version} · Updated {doc.updatedAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSendMessage(
                      'Broadcast Link',
                      `Shared ${doc.name} (${doc.version}) for ${soc.name}`
                    )
                  }
                  className="crystal-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Log Share Link
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md rounded-xl p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Capture Property Lead
            </h3>
            <p className="text-xs font-normal text-slate-500 mt-0.5">
              Automatic phone deduplication checks against active pipeline.
            </p>
            <form onSubmit={(e) => handleSubmitLead(e, false)} className="mt-4 space-y-3">
              <div>
                <label htmlFor="ld-name" className="block text-xs font-bold mb-1">
                  Prospect Name
                </label>
                <input
                  id="ld-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ld-phone" className="block text-xs font-bold mb-1">
                    Phone Number
                  </label>
                  <input
                    id="ld-phone"
                    type="text"
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setDuplicateDetected(false);
                    }}
                    placeholder="+92-300-..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="ld-source" className="block text-xs font-bold mb-1">
                    Source
                  </label>
                  <select
                    id="ld-source"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="Meta Ads">Meta Ads</option>
                    <option value="Google Ads">Google Ads</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Walk-in">Walk-in</option>
                    <option value="Call">Call</option>
                    <option value="Web Form">Web Form</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ld-soc" className="block text-xs font-bold mb-1">
                    Society Interest
                  </label>
                  <input
                    id="ld-soc"
                    type="text"
                    value={society}
                    onChange={(e) => setSociety(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="ld-size" className="block text-xs font-bold mb-1">
                    Size / Budget (PKR)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      id="ld-size"
                      type="text"
                      value={size}
                      onChange={(e) => setSize(e.target.value)}
                      className="w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs"
                    />
                    <input
                      aria-label="Budget in PKR"
                      type="number"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              </div>
              <div>
                <label htmlFor="ld-notes" className="block text-xs font-bold mb-1">
                  Call / Inquiry Notes
                </label>
                <textarea
                  id="ld-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              {error && <p className="text-xs font-bold text-red-600">{error}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="crystal-btn px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  Cancel
                </button>
                {duplicateDetected && (
                  <button
                    type="button"
                    onClick={(e) => handleSubmitLead(e, true)}
                    className="crystal-btn px-3 py-2 rounded-lg bg-amber-600 text-xs font-bold text-white"
                  >
                    Create Anyway
                  </button>
                )}
                <button
                  type="submit"
                  className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white shadow-sm"
                >
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCampaignModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Launch Marketing Campaign</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreateCampaign({ name: cmpName, channel: cmpChannel, budget: Number(cmpBudget) || 100000 });
                setShowCampaignModal(false);
                setCmpName('');
                setTab('campaigns');
              }}
              className="mt-4 space-y-3"
            >
              <div>
                <label htmlFor="cmp-name" className="block text-xs font-bold mb-1">Campaign Title</label>
                <input
                  id="cmp-name"
                  type="text"
                  required
                  value={cmpName}
                  onChange={(e) => setCmpName(e.target.value)}
                  placeholder="e.g. DHA Phase 9 Commercial Q1 Drive"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cmp-ch" className="block text-xs font-bold mb-1">Channel</label>
                  <select
                    id="cmp-ch"
                    value={cmpChannel}
                    onChange={(e) => setCmpChannel(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="Meta Ads">Meta Ads</option>
                    <option value="Google Ads">Google Ads</option>
                    <option value="WhatsApp Broadcast">WhatsApp Broadcast</option>
                    <option value="Outdoor">Outdoor</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cmp-bdg" className="block text-xs font-bold mb-1">Budget (PKR)</label>
                  <input
                    id="cmp-bdg"
                    type="number"
                    min={1000}
                    required
                    value={cmpBudget}
                    onChange={(e) => setCmpBudget(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCampaignModal(false)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-[#5E72E4] hover:bg-[#324CDD] text-xs font-bold text-white">
                  Launch Campaign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBroadcastModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="crystal-card w-full max-w-md p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">WhatsApp / SMS Bulk Broadcast</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Automatically excludes Lost leads and logs every dispatched notice.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onBroadcast({ channel: bcChannel, stage: bcStage, message: bcMsg });
                setShowBroadcastModal(false);
              }}
              className="mt-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bc-ch" className="block text-xs font-bold mb-1">Channel</label>
                  <select
                    id="bc-ch"
                    value={bcChannel}
                    onChange={(e) => setBcChannel(e.target.value as 'WhatsApp' | 'SMS')}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="WhatsApp">WhatsApp Business</option>
                    <option value="SMS">SMS Gateway</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="bc-st" className="block text-xs font-bold mb-1">Target Lead Stage</label>
                  <select
                    id="bc-st"
                    value={bcStage}
                    onChange={(e) => setBcStage(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                  >
                    <option value="all">All Active Leads</option>
                    {STAGES.filter((s) => s !== 'Lost').map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="bc-msg" className="block text-xs font-bold mb-1">Template Message</label>
                <textarea
                  id="bc-msg"
                  rows={3}
                  required
                  value={bcMsg}
                  onChange={(e) => setBcMsg(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowBroadcastModal(false)} className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                  Cancel
                </button>
                <button type="submit" className="crystal-btn px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white">
                  Queue Broadcast
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
