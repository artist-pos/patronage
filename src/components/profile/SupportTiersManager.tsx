"use client";

import { useState, useRef } from "react";
import { Pencil, Check, X, ChevronDown, ChevronUp, Mail, Download, Copy } from "lucide-react";
import {
  createSupportTier,
  updateSupportTier,
  deleteSupportTier,
  toggleSupportTierActive,
  getSupportIntentsForProfile,
} from "@/app/profile/support-tier-actions";
import type { SupportIntentWithProfile } from "@/app/profile/support-tier-actions";
import type { SupportTier, SupportTierType } from "@/types/database";
import { uploadImage } from "@/lib/upload-image";
import { SaveConfirmation } from "@/components/ui/SaveConfirmation";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import { EmptyState } from "@/components/ui/EmptyState";

interface Props {
  initialTiers: SupportTier[];
}

const TIER_TYPE_LABELS: Record<SupportTierType, string> = {
  one_off: "One-Off",
  recurring: "Recurring",
  service: "Service",
  project: "Project",
};

const PRESET_GROUPS: Array<{
  type: SupportTierType;
  label: string;
  bestFor: string;
  presets: Array<{ title: string; price: number; priceLabel: string; description: string }>;
}> = [
  {
    type: "one_off",
    label: "One-Off Support",
    bestFor: "Low-friction validation.",
    presets: [
      { title: "Studio Fuel", price: 10, priceLabel: "$10 – $50", description: "A quick contribution to cover a specific material cost, like a tube of paint, a roll of film, or a 3D scan processing fee." },
      { title: "Research Grant", price: 100, priceLabel: "$100 – $500", description: "A one-time boost to fund the deep-work phase of a new concept, helping you step away from commercial work for a few days." },
    ],
  },
  {
    type: "recurring",
    label: "Recurring Support",
    bestFor: "Consistent income and community building.",
    presets: [
      { title: "Studio Pass", price: 5, priceLabel: "$5 – $15/month", description: "Monthly access to a process feed: behind-the-scenes sketches, experiments, or drafts that aren't ready for the public eye." },
      { title: "Patron", price: 25, priceLabel: "$25 – $50/month", description: "A commitment to your long-term practice. Often includes a monthly shout-out or an invitation to a private annual studio tour." },
    ],
  },
  {
    type: "service",
    label: "Service / Product",
    bestFor: "Creating tangible value for the supporter.",
    presets: [
      { title: "Print Club", price: 50, priceLabel: "$50 – $150/quarter", description: "Every three months, the supporter receives a signed, limited-edition small-format print or high-res digital asset." },
      { title: "Monthly Demo", price: 20, priceLabel: "$20/month", description: "An unreleased track, a raw file, or a project source file delivered once a month, for musicians and digital artists." },
    ],
  },
  {
    type: "project",
    label: "Project Support",
    bestFor: "Funding a specific outcome with measurable impact.",
    presets: [
      { title: "Production Partner", price: 500, priceLabel: "$500 – $2,500", description: "Directly funds the fabrication of a single public work. The supporter is credited in the project's digital provenance on the platform." },
      { title: "Exhibition Sponsor", price: 5000, priceLabel: "$5,000+", description: "Covers the logistical costs of a full installation or exhibition, including site permits, insurance, and professional documentation." },
    ],
  },
];

const inputCls =
  "w-full text-sm border border-border px-3 py-2 bg-background focus:outline-none focus:border-black";

interface TierFormState {
  title: string;
  price: string;
  description: string;
  tier_type: SupportTierType | "";
}

type IntentRow = SupportIntentWithProfile;

const EMPTY_FORM: TierFormState = { title: "", price: "", description: "", tier_type: "" };

export function SupportTiersManager({ initialTiers }: Props) {
  const [tiers, setTiers] = useState<SupportTier[]>(initialTiers);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<TierFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<TierFormState>(EMPTY_FORM);
  const [editImageUrl, setEditImageUrl] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  // Intent dashboard
  const [intents, setIntents] = useState<IntentRow[] | null>(null);
  const [loadingIntents, setLoadingIntents] = useState(false);
  const [showIntents, setShowIntents] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  function applyPreset(type: SupportTierType, preset: { title: string; price: number; description: string }) {
    setForm({ title: preset.title, price: String(preset.price), description: preset.description, tier_type: type });
    setShowForm(true);
  }

  function startEdit(tier: SupportTier) {
    setEditingId(tier.id);
    setEditForm({
      title: tier.title,
      price: String(tier.price),
      description: tier.description ?? "",
      tier_type: tier.tier_type ?? "",
    });
    setEditImageUrl(tier.tier_image_url ?? null);
  }

  async function handleImageUpload(tierId: string, file: File) {
    setImageUploading(true);
    try {
      // Uploads land in the owner's own folder (the upload route checks it).
      const ownerId = tiers.find((t) => t.id === tierId)?.profile_id;
      if (!ownerId) throw new Error("Unknown tier");
      const result = await uploadImage(file, {
        bucket: "portfolio",
        path: `${ownerId}/tier-images/${tierId}-${Date.now()}.webp`,
        maxWidth: 800,
        quality: 85,
        upsert: true,
      });
      setEditImageUrl(result.url);
    } catch {
      // ignore upload errors silently — user can retry
    }
    setImageUploading(false);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.price) return;
    setSaving(true);
    setFormError(null);
    const result = await createSupportTier({
      title: form.title.trim(),
      price: parseFloat(form.price),
      description: form.description.trim() || undefined,
      tier_type: form.tier_type || undefined,
    });
    if (result.error) {
      setFormError(result.error);
      setSaving(false);
      return;
    }
    setTiers(prev => [
      ...prev,
      {
        id: `temp-${Date.now()}`,
        profile_id: "",
        title: form.title.trim(),
        price: parseFloat(form.price),
        description: form.description.trim() || null,
        tier_type: (form.tier_type as SupportTierType) || null,
        sort_order: prev.length,
        is_active: true,
        stripe_product_id: null,
        stripe_price_id: null,
        tier_image_url: null,
        created_at: new Date().toISOString(),
      } satisfies SupportTier,
    ]);
    setForm(EMPTY_FORM);
    setShowForm(false);
    setSaving(false);
  }

  async function handleUpdate(tierId: string) {
    if (!editForm.title.trim() || !editForm.price) return;
    setBusy(tierId);
    const result = await updateSupportTier(tierId, {
      title: editForm.title.trim(),
      price: parseFloat(editForm.price),
      description: editForm.description.trim() || undefined,
      tier_type: (editForm.tier_type as SupportTierType) || null,
      tier_image_url: editImageUrl,
    });
    if (!result.error) {
      setTiers(prev =>
        prev.map(t =>
          t.id === tierId
            ? {
                ...t,
                title: editForm.title.trim(),
                price: parseFloat(editForm.price),
                description: editForm.description.trim() || null,
                tier_type: (editForm.tier_type as SupportTierType) || null,
                tier_image_url: editImageUrl,
              }
            : t
        )
      );
      setEditingId(null);
    }
    setBusy(null);
  }

  async function handleDelete(tierId: string) {
    setBusy(tierId);
    const result = await deleteSupportTier(tierId);
    if (!result.error) setTiers(prev => prev.filter(t => t.id !== tierId));
    setBusy(null);
    setDeleteTarget(null);
  }

  async function handleToggleActive(tier: SupportTier) {
    setBusy(tier.id);
    const result = await toggleSupportTierActive(tier.id, !tier.is_active);
    if (!result.error) setTiers(prev => prev.map(t => t.id === tier.id ? { ...t, is_active: !t.is_active } : t));
    setBusy(null);
  }

  async function handleLoadIntents() {
    if (intents !== null) {
      setShowIntents(v => !v);
      return;
    }
    setLoadingIntents(true);
    const result = await getSupportIntentsForProfile();
    setIntents(result.intents ?? []);
    setShowIntents(true);
    setLoadingIntents(false);
  }

  function handleCopyEmails() {
    if (!intents?.length) return;
    const unique = [...new Set(intents.map(i => i.email))].join(", ");
    navigator.clipboard.writeText(unique);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  function handleExportCSV() {
    if (!intents?.length) return;
    const rows = [["Email", "Name", "Patronage username", "Tier", "Date"]];
    for (const i of intents) {
      const tierName = tiers.find(t => t.id === i.tier_id)?.title ?? "";
      rows.push([
        i.email,
        i.profile?.full_name ?? "",
        i.profile?.username ?? "",
        tierName,
        new Date(i.created_at).toLocaleDateString("en-NZ"),
      ]);
    }
    const csv = rows.map(r => r.map(v => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "supporters.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleSave() {
    // If the create form is open and valid, submit it first
    if (showForm && form.title.trim() && form.price) {
      await handleCreate(new Event("submit") as unknown as React.FormEvent);
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  // Group intents by tier for the dashboard
  const intentsByTier = (intents ?? []).reduce<Record<string, IntentRow[]>>((acc, i) => {
    (acc[i.tier_id] ??= []).push(i);
    return acc;
  }, {});
  const totalIntents = (intents ?? []).length;

  return (
    <div className="space-y-6" id="support-tiers">

      {/* Existing tiers */}
      {tiers.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {tiers.map(tier => (
            <div key={tier.id} className={editingId === tier.id ? "col-span-full" : ""}>
              {editingId === tier.id ? (
                <div className="space-y-3 border border-foreground bg-white p-4">
                  <TierForm
                    form={editForm}
                    setForm={setEditForm}
                    inputCls={inputCls}
                  />
                  {/* Tier image */}
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Tier image (optional)</p>
                    {editImageUrl && (
                      <div className="relative w-24 h-24">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={editImageUrl} alt="" className="w-24 h-24 object-cover border border-border" />
                        <button
                          type="button"
                          onClick={() => setEditImageUrl(null)}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-white border border-border rounded-full flex items-center justify-center hover:bg-stone-50"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageUpload(tier.id, file);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={imageUploading}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
                    >
                      {imageUploading ? "Uploading…" : editImageUrl ? "Replace image" : "Upload image"}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleUpdate(tier.id)}
                      disabled={busy === tier.id || imageUploading}
                      className="flex items-center gap-1.5 text-xs bg-black text-white px-3 py-1.5 hover:opacity-80 disabled:opacity-40 transition-opacity"
                    >
                      <Check className="w-3 h-3" />
                      {busy === tier.id ? "Saving…" : "Save"}
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                      <X className="w-3 h-3" />Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className={`flex h-full flex-col border border-border bg-white p-4 ${tier.is_active ? "" : "opacity-60"}`}>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-[color:var(--ink3)]">
                      {tier.tier_type ? TIER_TYPE_LABELS[tier.tier_type] : "Tier"}{!tier.is_active && " · Hidden"}
                    </p>
                    <p className="mt-1 text-[18px] leading-6">{tier.title}</p>
                    <p className="text-[15px]">${tier.price.toLocaleString("en-NZ")}{tier.tier_type === "recurring" ? " / month" : ""}</p>
                    {tier.description && <p className="mt-2 text-[13px] leading-5 text-[color:var(--ink3)]">{tier.description}</p>}
                    {/* Intent count: private to the artist */}
                    {intents !== null && (
                      <p className="mt-3 border-t border-[#EFEEEC] pt-2 text-[13px] text-[color:var(--ink3)]">
                        {(intentsByTier[tier.id] ?? []).length} interested · only you see this
                      </p>
                    )}
                    {/* Intent list under this tier */}
                    {showIntents && intents !== null && (intentsByTier[tier.id] ?? []).length > 0 && (
                      <div className="mt-2 space-y-2">
                        {(intentsByTier[tier.id] ?? []).map(i => (
                          <div key={i.id} className="flex items-center gap-3">
                            <div className="flex-1 min-w-0">
                              {i.profile ? (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-medium text-foreground">{i.profile.full_name ?? i.profile.username}</span>
                                  <span className="text-xs text-muted-foreground">·</span>
                                  <span className="text-xs text-muted-foreground">{i.email}</span>
                                </div>
                              ) : (
                                <span className="text-xs text-muted-foreground">{i.email}</span>
                              )}
                            </div>
                            {i.profile && (
                              <a
                                href={`/${i.profile.username}`}
                                className="text-xs text-muted-foreground hover:text-foreground transition-colors shrink-0"
                              >
                                View profile
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="mt-3 flex items-center gap-3 text-[13px]">
                    <button onClick={() => startEdit(tier)} className="flex items-center gap-1 text-muted-foreground hover:text-foreground transition-colors">
                      <Pencil className="w-3 h-3" />Edit
                    </button>
                    <span className="text-border">·</span>
                    <button onClick={() => handleToggleActive(tier)} disabled={busy === tier.id} className="text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40">
                      {tier.is_active ? "Hide" : "Show"}
                    </button>
                    <span className="text-border">·</span>
                    <button onClick={() => setDeleteTarget(tier.id)} disabled={busy === tier.id} className="text-destructive hover:opacity-70 transition-opacity disabled:opacity-40">
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {!showForm && (
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="flex min-h-[140px] items-center justify-center border border-dashed border-[#C9C4BE] text-[14px] text-[color:var(--ink3)] hover:border-foreground hover:text-foreground"
            >
              Add a tier
            </button>
          )}
        </div>
      )}

      {tiers.length === 0 && !showForm && (
        <EmptyState
          title="No support tiers yet"
          description="Create tiers so patrons can back your practice — one-off or recurring. Choose a starting point below or build a custom tier."
        />
      )}

      {/* Supporter list controls */}
      {tiers.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border">
          <button
            type="button"
            onClick={handleLoadIntents}
            disabled={loadingIntents}
            className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
          >
            {showIntents ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <Mail className="w-3.5 h-3.5" />
            {loadingIntents ? "Loading…" : showIntents ? `Hide supporters (${totalIntents})` : "See interested supporters"}
          </button>
          {intents !== null && intents.length > 0 && (
            <>
              <span className="text-border text-xs">·</span>
              <button
                type="button"
                onClick={handleCopyEmails}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? "Copied!" : "Copy emails"}
              </button>
              <span className="text-border text-xs">·</span>
              <button
                type="button"
                onClick={handleExportCSV}
                className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </>
          )}
        </div>
      )}

      {/* Preset grid — grouped by category */}
      {!showForm && (
        <div className="space-y-4">
          <h3 className="border-b border-foreground pb-2 text-[12px] font-medium uppercase tracking-[0.12em]">Quick start</h3>
          {PRESET_GROUPS.map(group => (
            <div key={group.type} className="space-y-2">
              <div>
                <p className="text-xs font-medium">{group.label}</p>
                <p className="text-xs text-muted-foreground">Best for: {group.bestFor}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {group.presets.map(preset => {
                  const alreadyAdded = tiers.some(t => t.title === preset.title);
                  return (
                    <button
                      key={preset.title}
                      type="button"
                      onClick={() => applyPreset(group.type, preset)}
                      disabled={alreadyAdded}
                      className="space-y-1 border border-border bg-white p-4 text-left transition-colors hover:border-foreground disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <p className="text-[14px]">{preset.title}</p>
                      <p className="text-[13px] text-[color:var(--ink3)]">{preset.priceLabel}</p>
                      <p className="text-[13px] leading-5 text-[color:var(--ink3)]">{preset.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Custom add form */}
      {showForm ? (
        <form onSubmit={handleCreate} className="space-y-3 border border-foreground bg-white p-4">
          <p className="text-[12px] font-medium uppercase tracking-[0.12em]">New tier</p>
          <TierForm form={form} setForm={setForm} inputCls={inputCls} />
          {formError && <p className="text-sm text-destructive">{formError}</p>}
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving || !form.title || !form.price}
              className="btn btn-primary disabled:opacity-40"
            >
              {saving ? "Saving…" : "Add tier"}
            </button>
            <button
              type="button"
              onClick={() => { setShowForm(false); setForm(EMPTY_FORM); setFormError(null); }}
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : tiers.length === 0 ? (
        <button type="button" onClick={() => setShowForm(true)} className="btn btn-outline">
          New tier
        </button>
      ) : null}

      {/* Save button */}
      <div className="pt-4 border-t border-border flex items-center gap-4">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="btn btn-primary disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
        <SaveConfirmation message="Support settings saved" visible={saved} />
      </div>

      {/* Delete confirmation modal */}
      <ConfirmationModal
        open={deleteTarget !== null}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="Delete tier?"
        description="This tier and any captured interest from supporters will be permanently deleted."
        confirmLabel="Delete tier"
        destructive
        onConfirm={() => { if (deleteTarget) handleDelete(deleteTarget); }}
        isPending={busy !== null}
      />
    </div>
  );
}

// Shared form fields (used for both create and edit)
function TierForm({
  form,
  setForm,
  inputCls,
}: {
  form: { title: string; price: string; description: string; tier_type: SupportTierType | "" };
  setForm: React.Dispatch<React.SetStateAction<{ title: string; price: string; description: string; tier_type: SupportTierType | "" }>>;
  inputCls: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="col-span-2 space-y-1">
        <label className="text-xs text-muted-foreground">Title</label>
        <input
          type="text"
          value={form.title}
          onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
          placeholder="e.g. The Studio Member"
          className={inputCls}
          required
        />
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Type</label>
        <select
          value={form.tier_type}
          onChange={e => setForm(f => ({ ...f, tier_type: e.target.value as SupportTierType | "" }))}
          className={inputCls}
        >
          <option value="">– select type –</option>
          <option value="one_off">One-Off</option>
          <option value="recurring">Recurring</option>
          <option value="service">Service</option>
          <option value="project">Project</option>
        </select>
      </div>
      <div className="space-y-1">
        <label className="text-xs text-muted-foreground">Price (NZD)</label>
        <input
          type="number"
          value={form.price}
          onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
          placeholder="25"
          min="1"
          step="0.01"
          className={inputCls}
          required
        />
      </div>
      <div className="col-span-2 space-y-1">
        <label className="text-xs text-muted-foreground">Description</label>
        <input
          type="text"
          value={form.description}
          onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="What supporters receive"
          className={inputCls}
        />
      </div>
      {form.price && parseFloat(form.price) > 0 && (
        <PayoutBreakdown priceMajor={parseFloat(form.price)} isRecurring={form.tier_type === "recurring"} />
      )}
    </div>
  );
}

/**
 * Up-front payout disclosure for the artist. Patronage takes 10% of the
 * tier price; the Stripe processing fee is added on top of the buyer's
 * total so the artist takes home the full intended cut. NZ Fair Trading
 * Act requires this not be misleading.
 */
function PayoutBreakdown({ priceMajor, isRecurring }: { priceMajor: number; isRecurring: boolean }) {
  const commission = priceMajor * 0.1;
  const takeHome = priceMajor - commission;
  return (
    <div className="col-span-2 border border-stone-200 px-3 py-2.5 space-y-1 text-xs">
      <p className="font-medium uppercase tracking-widest text-xs text-stone-500">
        Your take-home{isRecurring ? " / month" : ""}
      </p>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Listing price</span>
        <span className="">NZD {priceMajor.toFixed(2)}</span>
      </div>
      <div className="flex justify-between">
        <span className="text-muted-foreground">Patronage commission (10%)</span>
        <span className="">−NZD {commission.toFixed(2)}</span>
      </div>
      <div className="flex justify-between border-t border-stone-200 pt-1 mt-1">
        <span className="font-medium">You receive</span>
        <span className="font-medium">NZD {takeHome.toFixed(2)}</span>
      </div>
      <p className="text-xs text-muted-foreground pt-1 leading-relaxed">
        Card processing fee (2.9% + 30c) is added to the supporter&rsquo;s total at checkout. It doesn&rsquo;t come out of your share.
      </p>
    </div>
  );
}
