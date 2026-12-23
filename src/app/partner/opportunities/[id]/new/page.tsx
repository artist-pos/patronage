import { PUBLIC_OPPORTUNITY_COLUMNS } from "@/lib/columns";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { WizardShell } from "@/components/partner/wizard/WizardShell";
import { getRubricCriteria, getPartnerDocuments } from "./actions";
import { isOrgMember } from "@/lib/partner-org";
import type { Opportunity, PartnerDocument } from "@/types/database";
import type { LocalCriterion } from "@/components/partner/wizard/RubricBuilder";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string; type?: string }>;
}

export default async function NewOpportunityWizardPage({ params, searchParams }: Props) {
  const [{ id }, { step: stepParam, type: typeParam }] = await Promise.all([
    params,
    searchParams,
  ]);

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  const { data: viewer } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  const isAdminUser = viewer?.role === "admin" || viewer?.role === "owner";

  const [oppResult, criteriaResult, docsResult] = await Promise.all([
    supabase
      .from("opportunities")
      .select(PUBLIC_OPPORTUNITY_COLUMNS)
      .eq("id", id)
      .single(),
    getRubricCriteria(id),
    getPartnerDocuments(id),
  ]);

  // Admins list on behalf of an org they are not a member of
  if (!oppResult.data || (!isAdminUser && !(await isOrgMember(supabase, user.id, oppResult.data.profile_id)))) redirect("/studio");

  const opp = oppResult.data as Opportunity;
  const isPipeline = typeParam === "pipeline" || opp.routing_type === "pipeline";

  const pipelineSteps = [1, 2, 3, 4, 5];
  const freeSteps = [2, 3];
  const validSteps = isPipeline ? pipelineSteps : freeSteps;

  // Older links pointed at step 6 (the review step); it is step 5 now.
  const parsedStep = parseInt(stepParam ?? "1");
  const requestedStep = isPipeline && parsedStep === 6 ? 5 : parsedStep;
  const initialStep = validSteps.includes(requestedStep)
    ? requestedStep
    : validSteps[0];

  const initialCriteria: LocalCriterion[] = criteriaResult.map((c) => ({
    id: c.id,
    label: c.label,
    helper: c.helper,
    weight: c.weight,
    scale_max: c.scale_max,
    position: c.position,
    locked: c.locked,
  }));

  return (
    <div className="min-h-screen bg-background">
      <WizardShell
        opp={opp}
        initialStep={initialStep}
        isPipeline={isPipeline}
        initialCriteria={initialCriteria}
        initialDocuments={docsResult}
        canCreateOrg={isAdminUser}
      />
    </div>
  );
}
