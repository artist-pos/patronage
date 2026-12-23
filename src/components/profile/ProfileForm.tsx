"use client";

import { useActionState, useRef, useState } from "react";
import { upsertProfileAction, updateProfileAction, type ProfileFormState } from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SaveConfirmation } from "@/components/ui/SaveConfirmation";
import { RichTextArea } from "@/components/ui/RichTextArea";
import { MediumInput } from "./MediumInput";
import { DisciplineInput } from "./DisciplineInput";
import { LocationPicker } from "./LocationPicker";
import type { Profile, DisciplineEnum, CityWithRegion, LocalBoard } from "@/types/database";
import type { ArtsOrganisation } from "@/lib/regions";
import { IDENTITY_TAGS } from "@/lib/constants/demographics";
import { SELECTABLE_COUNTRIES as COUNTRIES } from "@/lib/constants/countries";
import { ageBand, EARLIEST_ESTABLISHED_YEAR } from "@/lib/age";

const STAGES = ["Emerging", "Mid-Career", "Established", "Open"] as const;

interface Props {
  profile: Profile | null;
  role: Profile["role"];
  /** NZ location taxonomy for the type-to-search field. */
  cities: CityWithRegion[];
  boards: LocalBoard[];
  /** Regional arts bodies an artist may name as theirs (189). */
  artsOrgs: ArtsOrganisation[];
  /** When true, stay on the page after saving instead of redirecting. */
  stayOnPage?: boolean;
  /** Set when a member is editing an organisation they were added to, not their own profile. */
  orgId?: string;
}

export function ProfileForm({ profile, role, cities, boards, artsOrgs, stayOnPage, orgId }: Props) {
  const isArtist = role === "artist" || role === "owner";
  const [state, action, isPending] = useActionState<ProfileFormState, FormData>(
    stayOnPage ? updateProfileAction : upsertProfileAction,
    {}
  );

  const isOrg = role === "partner";
  // For an organisation the same field is the year it was established.
  const currentYear = new Date().getFullYear();
  const minYear = isOrg ? EARLIEST_ESTABLISHED_YEAR : 1920;
  const maxYear = isOrg ? currentYear : currentYear - 10;

  // The year someone turns 18 is ambiguous (17 or 18 depending on the month),
  // so that one year asks. Under 18 is told how their profile is shown.
  const savedYear = (profile as Profile & { year_of_birth?: number | null })?.year_of_birth ?? null;
  const [yearInput, setYearInput] = useState(savedYear ? String(savedYear) : "");
  const band = isOrg ? "unknown" : ageBand(parseInt(yearInput, 10) || null);
  const savedConfirmed = (profile as Profile & { age_confirmed_adult?: boolean })?.age_confirmed_adult ?? false;

  // Controlled, so a failed save keeps what was typed (React resets
  // uncontrolled fields after a form action) and the error sits next to it.
  const [username, setUsername] = useState(profile?.username ?? "");
  const formRef = useRef<HTMLFormElement>(null);
  // Dirty since the last save: an edit records the result it was made under,
  // so a new result from the action (a save) clears it without an effect.
  const [editedUnder, setEditedUnder] = useState<ProfileFormState | null>(null);
  const dirty = editedUnder === state;
  const setDirty = (on: boolean) => setEditedUnder(on ? state : null);

  return (
    <form
      ref={formRef}
      action={action}
      onInput={() => setDirty(true)}
      onChange={() => setDirty(true)}
      className="space-y-6"
    >
      {orgId && <input type="hidden" name="org_id" value={orgId} />}
      {state.error && (
        <p className="text-sm text-destructive">{state.error}</p>
      )}

      <Sec title={isArtist ? "Name and statement" : "Name and address"} />
      <div className="space-y-2">
        <Label htmlFor="username">
          Username <span className="text-destructive">*</span>
        </Label>
        <Input
          id="username"
          name="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="yourname"
          required
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={!!state.fieldErrors?.username || undefined}
          className="border-black"
        />
        {state.fieldErrors?.username && (
          <p className="text-sm text-destructive">{state.fieldErrors.username}</p>
        )}
        <p className="text-sm text-muted-foreground">
          Your public URL will be patronage.nz/<strong>username</strong>
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="full_name">{isOrg ? "Organisation name" : "Full name"}</Label>
        <Input
          id="full_name"
          name="full_name"
          defaultValue={profile?.full_name ?? ""}
          placeholder="Your name"
          className="border-black"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="bio">{isArtist ? "Artist statement" : isOrg ? "About the organisation" : "About you"}</Label>
        <RichTextArea
          id="bio"
          name="bio"
          defaultValue={profile?.bio ?? ""}
          rows={4}
          placeholder={isArtist ? "A short description of your practice…" : "Describe your mission or interest in supporting the arts…"}
        />
      </div>

      <Sec title={"Where you\u2019re based"} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <LocationPicker
          cities={cities}
          boards={boards}
          defaultLocalBoardId={(profile as Profile & { local_board_id?: string | null })?.local_board_id ?? null}
          defaultCityId={(profile as Profile & { city_id?: string | null })?.city_id ?? null}
          defaultFreeform={(profile as Profile & { city?: string | null })?.city ?? null}
          defaultRegionId={(profile as Profile & { region_id?: string | null })?.region_id ?? null}
          allowNationwide={isOrg}
          defaultNationwide={!!profile?.is_nationwide}
          required
          error={state.fieldErrors?.city}
        />

        {/* Which arts body is theirs. A region can be served by more than one,
            and the artist is the one who knows. Kept off the public profile:
            naming an organisation in public would associate them with it
            without the organisation agreeing, which is the thing consent is
            for. This only decides whose list they show up on privately. */}
        {isArtist && artsOrgs.length > 0 && (
          <div className="space-y-2">
            <Label htmlFor="arts_org_id">Your regional arts organisation</Label>
            <select
              id="arts_org_id"
              name="arts_org_id"
              defaultValue={
                (profile as Profile & { arts_org_id?: string | null })?.arts_org_id ?? ""
              }
              className="w-full border border-border bg-background px-3 py-2 text-base focus-visible:outline-none sm:text-sm"
            >
              <option value="">None</option>
              {artsOrgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <p className="text-sm text-muted-foreground">
              Optional. Only they can see it, and it does not appear on your
              profile or change which regional page you show on.
            </p>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="country">
            Country <span className="text-destructive">*</span>
          </Label>
          <select
            id="country"
            name="country"
            defaultValue={profile?.country ?? ""}
            required
            className="w-full border border-black bg-background px-3 py-2 text-sm focus-visible:outline-none"
          >
            <option value="">– Select –</option>
            {COUNTRIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          {state.fieldErrors?.country && (
            <p className="text-sm text-destructive">{state.fieldErrors.country}</p>
          )}
          <p className="text-sm text-muted-foreground">
            Where you&rsquo;re based. Choose Global if you&rsquo;re outside NZ and Australia.
          </p>
        </div>
      </div>

      <Sec title={isArtist ? "Practice" : isOrg ? "What you do" : "Taste"} />
      {isArtist && (
        <div className="space-y-2">
          <Label htmlFor="career_stage">Career stage</Label>
          <select
            id="career_stage"
            name="career_stage"
            defaultValue={profile?.career_stage ?? ""}
            className="w-full border border-black bg-background px-3 py-2 text-sm focus-visible:outline-none"
          >
            <option value="">– Select –</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-2">
        {isArtist ? (
          <>
            <Label>Disciplines</Label>
            <p className="text-sm text-muted-foreground">
              Select all that apply to your practice.
            </p>
            <DisciplineInput
              defaultValue={(profile?.disciplines ?? []) as DisciplineEnum[]}
            />
          </>
        ) : (
          <>
            <Label>Taste</Label>
            <MediumInput defaultValue={profile?.medium ?? []} />
          </>
        )}
      </div>

      <Sec title="Links" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="website_url">Website</Label>
          <Input
            id="website_url"
            name="website_url"
            type="url"
            defaultValue={profile?.website_url ?? ""}
            placeholder="https://yoursite.com"
            className="border-black"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="instagram_handle">Instagram</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">@</span>
            <Input
              id="instagram_handle"
              name="instagram_handle"
              defaultValue={profile?.instagram_handle ?? ""}
              placeholder="handle"
              className="pl-7 border-black"
            />
          </div>
        </div>
      </div>

      {/* ── Commissions (artists) ── */}
      {isArtist && (
        <div className="space-y-3">
          <Sec title="Commissions" />
          <input type="hidden" name="has_commission_fields" value="1" />
          <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input
              type="checkbox"
              name="open_for_commissions"
              defaultChecked={profile?.open_for_commissions ?? false}
              className="border-black"
            />
            Open for commissions
          </label>
          <p className="text-sm text-muted-foreground">
            Shows a green status on your profile and lets patrons filter the
            artist directory for artists taking commissions.
          </p>
          <div className="space-y-2">
            <Label htmlFor="commission_info">
              Commission details <span className="text-xs text-muted-foreground font-normal">(optional)</span>
            </Label>
            <RichTextArea
              id="commission_info"
              name="commission_info"
              defaultValue={profile?.commission_info ?? ""}
              rows={3}
              placeholder="What you take commissions for, typical lead time, price guidance…"
            />
          </div>
        </div>
      )}

      {/* ── Demographics (opt-in, private, for anonymised reporting) ── */}
      <div className="space-y-5">
        <div className="space-y-1">
          <Sec title="Demographics" note="Private · optional" />
          <p className="text-sm text-muted-foreground">
            This information is never shown on your public profile. It is used only for anonymised, aggregate reporting to help arts organisations understand who they are reaching.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="year_of_birth">
            {isOrg ? "Year established" : "Year of birth"} <span className="text-xs text-muted-foreground font-normal">(optional)</span>
          </Label>
          <Input
            id="year_of_birth"
            name="year_of_birth"
            type="number"
            min={minYear}
            max={maxYear}
            value={yearInput}
            onChange={(e) => setYearInput(e.target.value)}
            placeholder={`e.g. ${isOrg ? 1995 : currentYear - 30}`}
            className="border-black"
          />
          {state.fieldErrors?.year_of_birth && (
            <p className="text-sm text-destructive">{state.fieldErrors.year_of_birth}</p>
          )}
          {!isOrg && (
            <p className="text-sm text-muted-foreground">Used only for anonymised, aggregate age-bracket reporting.</p>
          )}
        </div>

        {band === "ask" && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Have you turned 18?</legend>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="radio" name="age_confirmed_adult" value="yes" defaultChecked={savedConfirmed} className="border-black" />
              Yes
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="radio" name="age_confirmed_adult" value="no" defaultChecked={!savedConfirmed} className="border-black" />
              Not yet
            </label>
          </fieldset>
        )}
        {(band === "minor" || band === "ask") && (
          <p className="text-sm text-muted-foreground border border-border p-3">
            Under 18? Your profile stays off search engines and out of Patronage&rsquo;s lists and directories. Anyone you
            send your link to can still open it.
          </p>
        )}

        <div className="space-y-2">
          <Label>
            How do you identify? <span className="text-xs text-muted-foreground font-normal">(optional, select all that apply)</span>
          </Label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-4">
            {IDENTITY_TAGS.map((tag) => {
              const checked = ((profile as Profile & { identity_tags?: string[] })?.identity_tags ?? []).includes(tag);
              return (
                <label key={tag} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    name="identity_tags"
                    value={tag}
                    defaultChecked={checked}
                    className="border-black"
                  />
                  {tag}
                </label>
              );
            })}
          </div>
          <p className="text-sm text-muted-foreground">Self-identified. Used only for anonymised, aggregate reporting. Never shown on your public profile.</p>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 flex items-center gap-3 border-t border-foreground bg-background px-4 py-3 sm:-mx-6 sm:px-6">
        <span className={`mr-auto text-[13px] ${dirty ? "text-[color:var(--amber)]" : "text-[color:var(--ink3)]"}`}>
          {isPending ? "Saving…" : dirty ? "Unsaved changes" : "All changes saved"}
        </span>
        {state.success && !dirty && <SaveConfirmation message="Profile saved" visible />}
        {dirty && !isPending && (
          <button
            type="button"
            onClick={() => {
              formRef.current?.reset();
              setYearInput(savedYear ? String(savedYear) : "");
              setDirty(false);
            }}
            className="btn btn-outline h-10"
          >
            Discard
          </button>
        )}
        <Button type="submit" disabled={isPending || !dirty}>
          {isPending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}

/** Section heading, as on the settings board. */
function Sec({ title, note }: { title: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-foreground pb-2 pt-4">
      <h2 className="text-[12px] font-medium uppercase tracking-[0.12em]">{title}</h2>
      {note && <span className="text-[12px] text-[color:var(--ink3)]">{note}</span>}
    </div>
  );
}
