// TEMPORARY local design preview — do not commit.
import { notFound } from "next/navigation";
import { SurveyExperience } from "../survey/[token]/SurveyExperience";

export default function SurveyPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <div>
      <SurveyExperience
        token="preview-token-not-real-0000"
        nameMode="optional"
        closeDate="Friday 31 October"
        state="open"
        message=""
        preview
      />
    </div>
  );
}
