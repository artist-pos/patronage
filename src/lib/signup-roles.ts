export type SignupRole = "artist" | "patron" | "partner";

/** The three ways to join, in the order every create-account surface shows them. */
export const SIGNUP_ROLES: { value: SignupRole; label: string; hint: string }[] = [
  { value: "artist", label: "I make art", hint: "Artists, designers, makers and creative practitioners: share your work and connect with opportunities." },
  { value: "patron", label: "I support art", hint: "Collect, commission, buy or financially support artists and their work." },
  { value: "partner", label: "I want to work with artists", hint: "Create opportunities, facilitate commissions, provide services or contribute to the wider arts ecosystem." },
];

export function isSignupRole(v: unknown): v is SignupRole {
  return v === "artist" || v === "patron" || v === "partner";
}
