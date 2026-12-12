"use client";

import { useState, useTransition } from "react";
import {
  createGroup,
  updateGroup,
  deleteGroup,
  bulkAssignToGroup,
} from "@/app/dashboard/collection/group-actions";
import type { CollectionGroup } from "@/types/database";
import type { CollectionEntry } from "@/lib/collection";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://patronage.nz";

interface Props {
  groups: CollectionGroup[];
  entries: CollectionEntry[];
  username: string;
  active: string | null;
  onActive: (id: string | null) => void;
}

export function CollectionGroupsManager({ groups: initialGroups, entries, username, active, onActive }: Props) {
  const [groups, setGroups] = useState<CollectionGroup[]>(initialGroups);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectingGroupId, setSelectingGroupId] = useState<string | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function embedCode(groupId: string) {
    const src = `${SITE_URL}/embed/${username}/collection?group=${groupId}`;
    return `<iframe src="${src}" width="100%" height="600" frameborder="0" style="border:none;overflow:hidden" scrolling="no" title="${username} Collection — Patronage"></iframe>`;
  }

  function copyEmbed(groupId: string) {
    navigator.clipboard.writeText(embedCode(groupId));
    setCopiedId(groupId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  function openSelector(group: CollectionGroup) {
    // Pre-select artworks already in this group
    const preSelected = new Set(
      entries
        .filter(e => e.membership.group_id === group.id)
        .map(e => e.membership.id)
    );
    setSelection(preSelected);
    setSelectingGroupId(group.id);
  }

  function closeSelector() {
    setSelectingGroupId(null);
    setSelection(new Set());
  }

  function handleSaveSelection(groupId: string) {
    setError(null);
    startTransition(async () => {
      const result = await bulkAssignToGroup(groupId, Array.from(selection));
      if (result.error) { setError(result.error); return; }
      closeSelector();
    });
  }

  function handleCreate() {
    if (!newName.trim()) return;
    setError(null);
    startTransition(async () => {
      const result = await createGroup(newName.trim());
      if (result.error) { setError(result.error); return; }
      setGroups(prev => [...prev, {
        id: result.id!,
        holder_id: "",
        name: newName.trim(),
        position: prev.length,
        created_at: new Date().toISOString(),
      }]);
      setNewName("");
      setCreating(false);
    });
  }

  function handleRename(id: string) {
    if (!editName.trim()) return;
    setError(null);
    startTransition(async () => {
      const result = await updateGroup(id, editName.trim());
      if (result.error) { setError(result.error); return; }
      setGroups(prev => prev.map(g => g.id === id ? { ...g, name: editName.trim() } : g));
      setEditingId(null);
    });
  }

  function handleDelete(id: string) {
    setError(null);
    if (selectingGroupId === id) closeSelector();
    startTransition(async () => {
      const result = await deleteGroup(id);
      if (result.error) { setError(result.error); return; }
      setGroups(prev => prev.filter(g => g.id !== id));
    });
  }

  const assignedCount = (groupId: string) =>
    entries.filter(e => e.membership.group_id === groupId).length;

  const rowCls = (on: boolean) =>
    `flex w-full items-center justify-between gap-3 px-2.5 py-2 text-left text-[14px] transition-colors ${
      on ? "bg-[#F0EEEA] text-foreground" : "text-[color:var(--ink2)] hover:bg-[color:var(--hover)] hover:text-foreground"
    }`;
  const linkCls = "text-[13px] text-[color:var(--ink3)] hover:text-foreground disabled:opacity-50";

  return (
    <div>
      <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[color:var(--ink3)]">Collections</p>

      <button type="button" onClick={() => onActive(null)} className={rowCls(active === null)}>
        All works<i className="not-italic text-[13px] text-[color:var(--ink3)]">{entries.length}</i>
      </button>

      {groups.map(group => (
        <div key={group.id}>
          {editingId === group.id ? (
            <div className="flex items-center gap-2 px-2.5 py-2">
              <input
                value={editName}
                onChange={e => setEditName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleRename(group.id); if (e.key === "Escape") setEditingId(null); }}
                autoFocus
                aria-label="Collection name"
                className="min-w-0 flex-1 border-b border-foreground bg-transparent text-[14px] focus:outline-none"
              />
              <button onClick={() => handleRename(group.id)} disabled={isPending} className="text-[13px] hover:opacity-70">Save</button>
              <button onClick={() => setEditingId(null)} className={linkCls}>Cancel</button>
            </div>
          ) : (
            <button type="button" onClick={() => onActive(group.id)} className={rowCls(active === group.id)}>
              <span className="min-w-0 truncate">{group.name}</span>
              <i className="not-italic text-[13px] text-[color:var(--ink3)]">{assignedCount(group.id)}</i>
            </button>
          )}

          {active === group.id && editingId !== group.id && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 px-2.5 pb-2.5 pt-1">
              <button
                type="button"
                onClick={() => selectingGroupId === group.id ? closeSelector() : openSelector(group)}
                className={linkCls}
              >
                {selectingGroupId === group.id ? "Done selecting" : "Choose works"}
              </button>
              <button type="button" onClick={() => copyEmbed(group.id)} className={linkCls}>
                {copiedId === group.id ? "Copied" : "Copy embed"}
              </button>
              <button type="button" onClick={() => { setEditingId(group.id); setEditName(group.name); }} className={linkCls}>
                Rename
              </button>
              <button
                type="button"
                onClick={() => { handleDelete(group.id); onActive(null); }}
                disabled={isPending}
                className="text-[13px] text-[#B42318] hover:opacity-70 disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          )}

          {selectingGroupId === group.id && (
            <div className="mb-2 border border-border bg-white p-2.5">
              <ul className="grid grid-cols-4 gap-1.5">
                {entries.map(entry => {
                  const id = entry.membership.id;
                  const checked = selection.has(id);
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => setSelection(prev => {
                          const next = new Set(prev);
                          if (next.has(id)) next.delete(id); else next.add(id);
                          return next;
                        })}
                        aria-pressed={checked}
                        className={`relative block aspect-square w-full overflow-hidden border-2 bg-[color:var(--well)] transition-colors ${
                          checked ? "border-foreground" : "border-transparent hover:border-[#D6D3D1]"
                        }`}
                        title={entry.artwork.title ?? entry.attributedArtist?.full_name ?? "Untitled"}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={entry.artwork.url} alt="" className="h-full w-full object-contain" loading="lazy" />
                        {checked && (
                          <span className="absolute left-0.5 top-0.5 flex h-3.5 w-3.5 items-center justify-center bg-foreground text-white">
                            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden><path d="M5 12l5 5L20 7" /></svg>
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSaveSelection(group.id)}
                  disabled={isPending}
                  className="btn btn-primary h-8 px-3 text-[13px] disabled:opacity-60"
                >
                  {isPending ? "Saving…" : `Save · ${selection.size}`}
                </button>
                <button type="button" onClick={closeSelector} className={linkCls}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      ))}

      {creating ? (
        <div className="flex items-center gap-2 px-2.5 py-2">
          <input
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") setCreating(false); }}
            placeholder="Name"
            aria-label="New collection name"
            autoFocus
            className="min-w-0 flex-1 border-b border-foreground bg-transparent text-[14px] focus:outline-none"
          />
          <button onClick={handleCreate} disabled={isPending || !newName.trim()} className="text-[13px] hover:opacity-70 disabled:opacity-40">
            Create
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[14px] text-[color:var(--ink3)] hover:text-foreground"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
          New collection
        </button>
      )}

      {error && <p className="mt-2 text-[13px] text-[#B42318]">{error}</p>}

      <p className="mt-3.5 border-t border-border pt-3 text-[13px] text-[color:var(--ink3)]">Each collection has its own embed.</p>
    </div>
  );
}
