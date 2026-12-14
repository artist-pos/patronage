"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateProject } from "@/actions/projects";
import { saveThanks } from "@/app/thanks/actions";
import { ThanksSection } from "@/components/thanks/ThanksSection";
import { ThanksEditor, thanksDraftProblem, toThanksEntries, type ThanksDraft } from "@/components/thanks/ThanksEditor";
import type { OwnThanks, PublicThanks } from "@/lib/thanks";

interface Props {
  projectId: string;
  initialTitle: string;
  initialDescription: string | null;
  thanks: PublicThanks[];
  ownThanks: OwnThanks[];
  thanksHighlightId?: string | null;
  /** Post an update, beside Edit. */
  actions: React.ReactNode;
  /** The artist line under the title. */
  below: React.ReactNode;
}

const H1 = "text-[40px] font-normal leading-[44px] tracking-[-0.025em] sm:text-[56px] sm:leading-[60px]";

/**
 * The artist's thread header. One Edit opens everything about the thread
 * (title, description, thanks) with one Save; otherwise it reads like
 * everyone else's view, plus Post an update.
 */
export function EditProjectHeader({ projectId, initialTitle, initialDescription, thanks, ownThanks, thanksHighlightId = null, actions, below }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [draft, setDraft] = useState<ThanksDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open() {
    setDraft(
      ownThanks.map((t) => ({
        key: t.id,
        id: t.id,
        profile_id: t.recipient_profile_id,
        name: t.recipient_name,
        email: null,
        message: t.message,
        kind: t.kind,
        username: t.username,
      })),
    );
    setError(null);
    setEditing(true);
  }

  async function handleSave() {
    if (!title.trim()) { setError("Give the thread a title."); return; }
    const problem = thanksDraftProblem(draft);
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError(null);
    const result = await updateProject(projectId, title, description || null);
    if (result.error) { setSaving(false); setError(result.error); return; }
    const t = await saveThanks({ projectId }, toThanksEntries(draft));
    setSaving(false);
    if (t.error) { setError(t.error); return; }
    setEditing(false);
    router.refresh();
  }

  function handleCancel() {
    setTitle(initialTitle);
    setDescription(initialDescription ?? "");
    setError(null);
    setEditing(false);
  }

  return (
    <div className="mt-[18px] flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="max-w-[720px] space-y-3">
            <label className="sr-only" htmlFor="thread-title-edit">Title</label>
            <input
              id="thread-title-edit"
              autoFocus
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={`w-full border-b border-foreground bg-transparent pb-1 focus:outline-none ${H1}`}
              placeholder="Thread title"
            />
            <label className="sr-only" htmlFor="thread-desc-edit">Description</label>
            <textarea
              id="thread-desc-edit"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full resize-none overflow-hidden border border-border bg-white px-3 py-2 text-[17px] leading-[26px] text-[#44403C] focus:border-foreground focus:outline-none"
              placeholder="What is this thread about? (optional)"
              onInput={(e) => { const t = e.currentTarget; t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }}
            />
            <div className="pt-2">
              <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">Thanks</p>
              <ThanksEditor draft={draft} onChange={setDraft} />
            </div>
            {error && <p className="text-sm text-[color:var(--red)]">{error}</p>}
            <div className="flex items-center gap-2 pt-1">
              <button type="button" onClick={handleSave} disabled={saving} className="btn btn-primary disabled:opacity-40">
                {saving ? "Saving…" : "Save"}
              </button>
              <button type="button" onClick={handleCancel} className="btn btn-outline">Cancel</button>
            </div>
          </div>
        ) : (
          <>
            <h1 className={H1}>{title}</h1>
            {description && <p className="mt-3.5 max-w-[720px] text-[19px] leading-[28px] text-[#44403C]">{description}</p>}
            <ThanksSection target={{ projectId }} items={thanks} own={null} highlightId={thanksHighlightId} className="mt-5 max-w-[720px]" />
          </>
        )}
        {below}
      </div>

      {!editing && (
        <div className="flex flex-none items-center gap-2">
          {actions}
          <button type="button" onClick={open} className="btn btn-outline">Edit</button>
        </div>
      )}
    </div>
  );
}
