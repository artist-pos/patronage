import { notFound } from "next/navigation";
import { getUpdateById } from "@/lib/feed";
import { ModalShell } from "@/components/projects/ModalShell";
import { PostViewer } from "@/components/projects/PostViewer";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ProjectModal({ params }: Props) {
  const { id } = await params;
  const update = await getUpdateById(id);
  if (!update) notFound();
  return (
    <ModalShell wide>
      <PostViewer update={update} popup />
    </ModalShell>
  );
}