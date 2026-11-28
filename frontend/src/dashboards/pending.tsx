"use client";

import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/Shell";
import { Panel } from "@/components/dashboard/kit";
import { Notice } from "@/components/ui/Page";
import { roleByKey, type RoleKey } from "@/data/roles";

/**
 * Dashboard for a role whose tools are not connected to the TBH One platform yet. It shows no sample data: only what
 * the dashboard will contain. Access still needs the role and, for every role above Member, the second sign-in step.
 */
export function PendingDashboard({ role, section }: { role: RoleKey; section: string }) {
  const r = roleByKey(role)!;
  const current = r.sections.find((s) => s.slug === section);
  return (
    <DashboardShell role={role} section={section}>
      {() =>
        current && current.slug !== "overview" ? (
          <Panel title={current.label}>
            <Notice tone="info" title="Coming soon">
              This part of the {r.label} dashboard is being connected to the TBH One platform. Nothing is shown until it works with real records.
            </Notice>
          </Panel>
        ) : (
          <Panel title={`${r.label} dashboard`}>
            <Notice tone="info" title="Being connected">
              Your role is active. The {r.short} tools are being connected to the TBH One platform and will appear here as each one goes live. No sample data is shown in the meantime.
            </Notice>
            <p className="small">What this dashboard will include:</p>
            <ul className="plain-list">
              {r.sections
                .filter((s) => s.slug !== "overview")
                .map((s) => (
                  <li key={s.slug}>{s.label}</li>
                ))}
            </ul>
            <p className="small muted">
              Your member tools (profile, consents, your data and role applications) work now in the <Link href="/dashboard/member">member dashboard</Link>.
            </p>
          </Panel>
        )
      }
    </DashboardShell>
  );
}

/** One dashboard section that is not connected yet (used inside dashboards that are partly live). */
export function SectionComingSoon({ title, role }: { title: string; role: RoleKey }) {
  return (
    <Panel title={title}>
      <Notice tone="info" title="Coming soon">
        This part of the {roleByKey(role)?.label ?? ""} dashboard is being connected to the TBH One platform. Nothing is shown until it works with real records.
      </Notice>
    </Panel>
  );
}
