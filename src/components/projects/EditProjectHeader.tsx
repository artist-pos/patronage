"use client";

import { useState } from "react";
import { updateProject } from "@/actions/projects";

interface Props {
  projectId: string;
  initialTitle: string;
  initialDescription: string | null;
  /** Smaller type, for the Explore thread popup. */
  compact?: boolean;
}

/** The thread's title and description, as the R11 thread board sets them, editable by the artist. */
export function EditProjectHeader({ projectId, initialTitle, initialDescription, compact = false }: Props) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const h1 = compact
    ? "text-[36px] font-normal leading-[40px] tracking-[-0.02em]"
    : "text-[40px] font-normal leading-[44px] tracking-[-0.025em] sm:text-[56px] sm:leading-[60px]";

  async function handleSave() {
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    const result = await updateProject(projectId, title, description || null);
    setSaving(false);
    if (result.error) { setError(result.error); return; }
    setEditing(false);
  }

  function handleCancel() {
    setTitle(initialTitle);
    setDescription(initialDescription ?? "");
    setError(null);
    setEditing(false);
  }

  if (!editing) {
    return (
      <div>
        <h1 className={h1}>{title}</h1>
        {description && <p className="mt-3.5 max-w-[720px] text-[19px] leading-[28px] text-[#44403C]">{description}</p>}
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="-ml-2 mt-2 h-7 px-2 text-[13px] text-[#8A8580] transition-colors hover:bg-[#EDEBE8] hover:text-foreground"
        >
          Edit title and description
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[720px] space-y-3">
      <label className="sr-only" htmlFor="thread-title-edit">Title</label>
      <input
        id="thread-title-edit"
        autoFocus
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className={`w-full border-b border-foreground bg-transparent pb-1 focus:outline-none ${h1}`}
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
      {error && <p className="text-sm text-[color:var(--red)]">{error}</p>}
      <div className="flex items-center gap-2">
        <button type="button" onClick={handleSave} disabled={saving || !title.trim()} className="btn btn-primary disabled:opacity-40">
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={handleCancel} className="btn btn-outline">Cancel</button>
      </div>
    </div>
  );
}
