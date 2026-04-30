// CRITICAL FILE — the 40s-to-5min experience. Plan §5.
// Server component: hydrates persona context + geometry, then hands off to the client experience.

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signatureToGeometry } from "@vessel/three-d";
import { loadConversationContext } from "@/server/persona-loader";
import { RoomExperience } from "@/components/RoomExperience";
import type { ExecutiveId, SessionId } from "@vessel/shared";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ token: string }>;
}

export default async function RoomPage({ params }: PageProps) {
  const { token } = await params;
  const c = await cookies();
  const execCookie = c.get("vessel_exec")?.value as ExecutiveId | undefined;
  const sessionCookie = c.get("vessel_session")?.value as SessionId | undefined;
  if (!execCookie || !sessionCookie) {
    redirect(`/r/${token}`);
  }

  const ctx = await loadConversationContext(execCookie);
  const mesh = signatureToGeometry({
    derived_metrics: ctx.signature.derived_metrics,
    signature_hash: ctx.signature.signature_hash,
    visual_profile: ctx.persona.spec.visual_profile,
  });

  return (
    <RoomExperience
      sessionId={sessionCookie}
      executiveName={ctx.executive.full_name}
      companyDisplayName={ctx.company.display_name}
      roomNumber={14}
      mesh={mesh}
    />
  );
}
