"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  inviteArtistToRoster,
  removeFromRoster,
  searchArtists,
  updateRosterYears,
} from "./actions";

export interface RosterEntry {
  membershipId: string;
  artistId: string;
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
  city: string | null;
  /** False while the artist has not yet confirmed. Nothing public renders. */
  accepted: boolean;
  startYear: number | null;
  endYear: number | null;
}

interface Props {
  entries: RosterEntry[];
  /** Alumni lists are dated and read as a timeline; rosters are a current list. */
  isAlumni: boolean;
  /** "represented artist" or "participant", for the copy. */
  rosterNoun: string;
  /** Set when managing another organisation's roster (the admin screen). */
  orgId?: string;
  /** Admin only: offer "they've already agreed", which lists someone without
   *  waiting for them to accept. */
  canListNow?: boolean;
}

interface Candidate {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
}

export function RosterManager({ entries, isAlumni, rosterNoun, orgId, canListNow = false }: Props) {
  const [listNow, setListNow] = useState(false);
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [picked, setPicked] = useState<Candidate | null>(null);
  const [startYear, setStartYear] = useState("");
  const [endYear, setEndYear] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  async function runSearch(value: string) {
    setQuery(value);
    setPicked(null);
    if (value.trim().length < 2) {
      setCandidates([]);
      return;
    }
    setCandidates(await searchArtists(value, orgId));
  }

  function flash(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 5000);
  }

  function submit() {
    if (!picked) return;
    setError(null);
    start(async () => {
      const result = await inviteArtistToRoster(
        {
          artistId: picked.id,
          startYear: startYear ? Number(startYear) : null,
          endYear: endYear ? Number(endYear) : null,
          listNow: canListNow && listNow,
        },
        orgId,
      );
      if (result.error) {
        setError(result.error);
        return;
      }
      flash(
        canListNow && listNow
          ? `${picked.full_name ?? picked.username} is now listed.`
          : `Invitation sent to ${picked.full_name ?? picked.username}.`,
      );
      setListNow(false);
      setPicked(null);
      setQuery("");
      setCandidates([]);
      setStartYear("");
      setEndYear("");
    });
  }

  const accepted = entries.filter((e) => e.accepted);
  const waiting = entries.filter((e) => !e.accepted);

  return (
    <section>
      {/* ── Add (R11 Partner roster board) ── */}
      <div className="border border-border bg-white px-5 py-4">
        <label htmlFor="roster-search" className="mb-2.5 block text-[12px] font-medium uppercase tracking-[0.12em]">
          Invite an artist already on Patronage
        </label>
        <input
          id="roster-search"
          type="text"
          value={query}
          onChange={(e) => runSearch(e.target.value)}
          placeholder="Search by name or username"
          className="h-10 w-full border border-[#D6D3D1] bg-white px-2.5 text-[14px] outline-none focus:border-foreground"
        />

        {candidates.length > 0 && !picked && (
          <ul className="border-x border-b border-border">
            {candidates.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    setPicked(c);
                    setQuery(c.full_name ?? c.username);
                    setCandidates([]);
                  }}
                  className="grid w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 px-2.5 py-2 text-left hover:bg-[#F5F4F1]"
                >
                  <Avatar url={c.avatar_url} name={c.full_name ?? c.username} />
                  <span className="truncate text-[14px]">{c.full_name ?? c.username}</span>
                  <span className="text-[13px] text-[color:var(--ink3)]">{c.city ?? `@${c.username}`}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {picked && (
          <div className="mt-3 space-y-3 border-t border-[#EFEEEC] pt-3 text-[14px]">
            <p>Invite <b className="font-medium">{picked.full_name ?? picked.username}</b> as a {rosterNoun}.</p>
            {isAlumni && (
              <div className="flex flex-wrap items-end gap-3">
                <YearField id="start-year" label="From" value={startYear} onChange={setStartYear} />
                <YearField id="end-year" label="To" value={endYear} onChange={setEndYear} hint="Leave empty if they are still there" />
              </div>
            )}
            {canListNow && (
              <label className="flex items-start gap-2 text-[13px]">
                <input type="checkbox" checked={listNow} onChange={(e) => setListNow(e.target.checked)} className="mt-0.5" />
                <span>They&rsquo;ve already agreed. List them now, without waiting for them to accept. They&rsquo;re messaged to let them know.</span>
              </label>
            )}
            <div className="flex items-center gap-3">
              <button type="button" onClick={submit} disabled={pending} className="btn btn-primary disabled:opacity-50">
                {pending ? "Saving…" : canListNow && listNow ? "List now" : "Send invitation"}
              </button>
              <button type="button" onClick={() => { setPicked(null); setQuery(""); }} className="text-[13px] text-[color:var(--ink3)] underline">
                Cancel
              </button>
            </div>
          </div>
        )}

        <p className="mt-2.5 text-[13px] text-[color:var(--ink3)]">They confirm before appearing anywhere public.</p>
        {error && <p className="mt-2 text-[14px] text-[color:var(--red)]">{error}</p>}
      </div>

      {accepted.length > 0 && (
        <>
          <h2 className="mb-2 mt-[26px] border-b border-foreground pb-2 text-[12px] font-medium uppercase tracking-[0.12em]">
            {isAlumni ? "Been through" : "On your page"} · {accepted.length}
          </h2>
          <ul>
            {accepted.map((e) => (
              <Row key={e.membershipId} entry={e} isAlumni={isAlumni} onFlash={flash} orgId={orgId} />
            ))}
          </ul>
        </>
      )}

      {waiting.length > 0 && (
        <>
          <h2 className="mb-2 mt-[22px] border-b border-foreground pb-2 text-[12px] font-medium uppercase tracking-[0.12em]">
            Waiting for them to confirm · {waiting.length}
          </h2>
          <ul>
            {waiting.map((e) => (
              <Row key={e.membershipId} entry={e} isAlumni={isAlumni} onFlash={flash} orgId={orgId} />
            ))}
          </ul>
        </>
      )}

      {entries.length === 0 && <p className="mt-[22px] text-[14px] text-[color:var(--ink3)]">Nobody on your list yet.</p>}

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 bg-foreground px-4 py-2.5 text-[14px] text-white">
          {toast}
        </div>
      )}
    </section>
  );
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden bg-[#E7E5E4] text-[12px] text-[#57534E]">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-full w-full object-cover" />
      ) : (
        name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()
      )}
    </span>
  );
}
function YearField({
  id,
  label,
  value,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs text-[color:var(--fg-muted)]">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1900}
        max={new Date().getFullYear() + 1}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="2024"
        className="w-24 border border-border bg-card px-3 py-2 text-[15px] outline-none focus:border-foreground"
      />
      {hint && <p className="text-xs text-[color:var(--fg-subtle)]">{hint}</p>}
    </div>
  );
}

function Row({
  entry,
  isAlumni,
  onFlash,
  orgId,
}: {
  entry: RosterEntry;
  isAlumni: boolean;
  onFlash: (m: string) => void;
  orgId?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [startYear, setStartYear] = useState(entry.startYear?.toString() ?? "");
  const [endYear, setEndYear] = useState(entry.endYear?.toString() ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const years = formatYears(entry.startYear, entry.endYear);

  const [menu, setMenu] = useState(false);
  const name = entry.fullName ?? entry.username;
  const remove = () =>
    start(async () => {
      const result = await removeFromRoster(entry.membershipId, orgId);
      if (result.error) {
        setError(result.error);
        return;
      }
      onFlash(entry.accepted ? "Removed from your page." : "Invitation withdrawn.");
    });

  return (
    <li className="group relative grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[#EFEEEC] py-2.5 sm:grid-cols-[36px_minmax(0,1fr)_140px_auto]">
      <Avatar url={entry.avatarUrl} name={name} />
      <span className="min-w-0">
        <Link href={`/${entry.username}`} className="block truncate text-[14px] hover:text-[color:var(--brand)]">{name}</Link>
        {isAlumni && !editing && <span className="block text-[13px] text-[color:var(--ink3)]">{years ?? "no years set"}</span>}
        {!entry.accepted && !isAlumni && <span className="block text-[13px] text-[color:var(--ink3)]">Invited</span>}
        {isAlumni && editing && (
          <span className="mt-1 flex items-center gap-2">
            <input type="number" aria-label="From year" value={startYear} onChange={(e) => setStartYear(e.target.value)} className="w-20 border border-border bg-white px-2 py-1 text-[13px] outline-none focus:border-foreground" />
            <span className="text-[13px] text-[color:var(--ink3)]">to</span>
            <input type="number" aria-label="To year" value={endYear} onChange={(e) => setEndYear(e.target.value)} className="w-20 border border-border bg-white px-2 py-1 text-[13px] outline-none focus:border-foreground" />
          </span>
        )}
      </span>
      <span className="hidden text-[13px] text-[color:var(--ink3)] sm:block">{entry.city ?? ""}</span>
      <span className="flex items-center gap-1">
        {isAlumni && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!editing) {
                setEditing(true);
                return;
              }
              setError(null);
              start(async () => {
                const result = await updateRosterYears(entry.membershipId, startYear ? Number(startYear) : null, endYear ? Number(endYear) : null, orgId);
                if (result.error) {
                  setError(result.error);
                  return;
                }
                setEditing(false);
                onFlash("Years updated.");
              });
            }}
            className="h-7 px-2 text-[13px] text-[#44403C] hover:bg-[#EDEBE8]"
          >
            {editing ? (pending ? "Saving…" : "Save") : "Edit years"}
          </button>
        )}
        {entry.accepted ? (
          <>
            <button type="button" aria-label={`More actions for ${name}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)} className="h-7 w-7 text-[#44403C] hover:bg-[#EDEBE8]">
              ⋯
            </button>
            {menu && (
              <div role="menu" className="absolute right-0 top-full z-20 min-w-[200px] border border-border bg-white py-1 text-[14px] shadow-md" onMouseLeave={() => setMenu(false)}>
                <Link role="menuitem" href={`/${entry.username}`} className="block px-3 py-1.5 hover:bg-[#F5F4F1]">View profile</Link>
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/${entry.username}`).then(() => onFlash("Profile link copied."));
                    setMenu(false);
                  }}
                  className="block w-full px-3 py-1.5 text-left hover:bg-[#F5F4F1]"
                >
                  Copy their profile link
                </button>
                <hr className="my-1 border-[#EFEEEC]" />
                <button role="menuitem" type="button" disabled={pending} onClick={() => { setMenu(false); remove(); }} className="block w-full px-3 py-1.5 text-left text-[color:var(--red)] hover:bg-[#F5F4F1]">
                  Remove from your page
                </button>
              </div>
            )}
          </>
        ) : (
          <button type="button" disabled={pending} onClick={remove} className="h-7 px-2 text-[13px] text-[#57534E] hover:bg-[#EDEBE8]">
            Withdraw
          </button>
        )}
      </span>
      {error && <p className="col-span-full text-[14px] text-[color:var(--red)]">{error}</p>}
    </li>
  );
}
function formatYears(start: number | null, end: number | null): string | null {
  if (start === null && end === null) return null;
  if (start !== null && end === null) return `${start} to now`;
  if (start === null) return `until ${end}`;
  return start === end ? `${start}` : `${start} to ${end}`;
}
