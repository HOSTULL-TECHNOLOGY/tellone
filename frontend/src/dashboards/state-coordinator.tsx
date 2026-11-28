"use client";

import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/Shell";
import { Kpis, Panel } from "@/components/dashboard/kit";
import { RoleApplicationsQueue, usePendingApplications } from "@/components/staff/RoleApplicationsQueue";
import { roles as allRoles } from "@/data/roles";
import { SectionComingSoon } from "./pending";

/**
 * State coordinator (ST-1, ST-5, CAR-32) on the TBH One API: decide street and ward leader applications in your own
 * state. The server limits the list to your state(s) and never lets anyone decide their own application.
 */
export default function StateCoordinatorDashboard({ section }: { section: string }) {
  return (
    <DashboardShell role="state-coordinator" section={section}>
      {(user) => {
        switch (section) {
          case "approvals":
          case "ward-applications":
            return <RoleApplicationsQueue title="Street and ward leader applications" intro="Applications from members in your state. Approve only after checking the applicant's identity and references." />;
          case "overview":
            return <Scorecard state={user.state} />;
          default:
            return <SectionComingSoon role="state-coordinator" title={allRoles.find((r) => r.key === "state-coordinator")?.sections.find((s) => s.slug === section)?.label ?? "Coming soon"} />;
        }
      }}
    </DashboardShell>
  );
}

function Scorecard({ state }: { state: string }) {
  const pending = usePendingApplications();
  return (
    <>
      <Kpis items={[{ label: "Leader applications waiting", value: pending ?? "…", tone: pending ? "warn" : undefined }]} />
      <Panel title="Your state" action={<Link href="/dashboard/state-coordinator/approvals">Applications</Link>}>
        <p>
          {pending === null ? "…" : pending ? `${pending} street or ward leader application${pending === 1 ? " is" : "s are"} waiting for your decision.` : "No leader applications are waiting."}
        </p>
        <p className="small muted">Member counts, ward coverage, events and payments for {state || "your state"} will appear here as those tools go live.</p>
      </Panel>
    </>
  );
}
