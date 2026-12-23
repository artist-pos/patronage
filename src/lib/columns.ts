/**
 * The columns the browser roles (anon, authenticated) may read, matching the
 * column grants in migration 244. Use these instead of `select("*")` whenever
 * the query runs through a session client (createClient / createPublicClient /
 * the browser client): `*` fails once any column is private.
 *
 * Private columns are read server-side with the service role, after checking
 * the caller may see them: readOwnProfile() (src/lib/supabase/own-profile.ts)
 * for one's own row, getProfile()/getProfileById() for a profile page.
 *
 * Typed as "*" on purpose: supabase-js infers a row type from a literal select
 * string, and a long joined list would infer an error type. To the type
 * checker the query reads every column, as it always did; at runtime it reads
 * only these.
 */

export const PUBLIC_PROFILE_COLUMNS = [
  "id", "username", "full_name", "bio", "country", "role", "career_stage", "medium", "cv_url", "avatar_url",
  "is_active", "is_patronage_supported", "created_at", "featured_image_url", "website_url",
  "instagram_handle", "banner_focus_y", "exhibition_history", "press_bibliography", "acquired_works",
  "hide_sold_section", "collection_public", "received_grants", "professional_cv_url", "support_enabled",
  "disciplines", "verified_at", "city", "identity_tags", "provenance_logo_url", "provenance_template_theme",
  "account_status", "provenance_primary_color", "provenance_accent_color", "provenance_font_pair",
  "provenance_orientation", "show_taste", "show_follows", "show_location", "show_previously_collected",
  "show_supporting", "organisation_type", "charitable_registration", "donation_enabled", "donation_url",
  "gallery_row_height", "gallery_gutter", "works_row_height", "works_h_gap", "works_v_gap",
  "stripe_connect_status", "is_spotlight", "works_last_row_align", "patron_embed_config", "gst_registered",
  "hide_blog_card", "open_for_commissions", "commission_info", "spotlight_until", "private_supporter",
  "region_id", "city_id", "org_category", "arts_org_id", "local_board_id", "is_minor", "education",
  "cohort_id", "is_nationwide", "email_verified_at",
].join(", ") as "*";

/** Columns of profiles that only the owner, their organisation and Patronage may read. */
export const PRIVATE_PROFILE_FIELDS = [
  "email", "year_of_birth", "age_confirmed_adult", "gst_number", "stripe_account_id",
  "digest_unsubscribe_token", "email_verify_hash", "email_verify_sent_at", "signup_source",
  "signup_source_opportunity_id", "signup_source_ref", "invited_by_org_id", "ui_prefs",
  "deadline_reminders", "profile_view_emails", "opportunity_alerts", "marketing_subscription",
  "weekly_digest", "location_needs_review", "org_invite_subject", "org_invite_headline",
  "org_invite_subhead", "org_invite_message", "org_invite_reply_to", "provenance_signature_url",
] as const;

/** Claim and invite bookkeeping on opportunities: Patronage only. */
export const PRIVATE_OPPORTUNITY_FIELDS = [
  "claim_token", "claim_token_expires_at", "claim_email", "submitter_email", "claim_invite_email",
  "claim_invite_sent_at", "claim_invite_scheduled_for", "claim_invite_template", "claim_link_opened_at",
  "claim_link_open_count", "claim_contact_name", "claim_current_tool", "claim_invite_auto",
] as const;

export const PUBLIC_OPPORTUNITY_COLUMNS = [
  "id", "title", "organiser", "description", "type", "country", "deadline", "url", "is_active", "created_at",
  "funding_amount", "featured_image_url", "grant_type", "recipients_count", "funding_range", "sub_categories",
  "city", "caption", "full_description", "is_featured", "profile_id", "status", "source_url", "slug", "opens_at",
  "entry_fee", "artist_payment_type", "travel_support", "travel_support_details", "view_count", "routing_type",
  "custom_fields", "show_badges_in_submission", "disciplines", "is_recurring", "recurrence_pattern",
  "recurrence_note", "next_opens_at", "region", "employment_type", "pipeline_config", "recurrence_open_day",
  "recurrence_close_day", "recurrence_end_date", "scraper_confidence", "tags", "career_stage",
  "entry_fee_currency", "entry_fee_local", "is_activation", "surface_type", "panels_available", "fee_per_artist",
  "campaign_duration_months", "location_address", "location_lat", "location_lng", "production_specs",
  "campaign_start_date", "campaign_end_date", "confidence", "pipeline_paid_at", "featured_until", "last_seen_at",
  "source_etag", "source_content_hash", "contact_email", "organiser_id", "application_links",
  "alternate_source_urls", "duplicate_of", "secondary_image_url", "source", "organiser_profile_id", "archived_at",
  "results_published_at", "applications_digest_at", "origin", "followers_alerted_at", "event_date",
  "event_time", "event_venue", "event_label",
].join(", ") as "*";

/** Removes private profile fields from a row read with the service role. */
export function stripPrivateProfileFields<T extends Record<string, unknown>>(row: T): T {
  const out: Record<string, unknown> = { ...row };
  for (const k of PRIVATE_PROFILE_FIELDS) delete out[k];
  return out as T;
}
