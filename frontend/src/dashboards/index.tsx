import type { ComponentType } from "react";
import type { RoleKey } from "@/data/roles";
import MemberDashboard from "./member";
import SafeguardingDashboard from "./safeguarding";
import NationalDashboard from "./national";
import StateCoordinatorDashboard from "./state-coordinator";
import FinanceDashboard from "./finance";
import { PendingDashboard } from "./pending";

/** A server-side wrapper that renders the (client) "being connected" dashboard for one role. */
function pending(role: RoleKey): ComponentType<{ section: string }> {
  function Pending({ section }: { section: string }) {
    return <PendingDashboard role={role} section={section} />;
  }
  Pending.displayName = `Pending(${role})`;
  return Pending;
}

/**
 * One component per role. The member, safeguarding, national, state coordinator and finance dashboards run on the TBH One API. The others are not connected yet, so they show
 * an honest "being connected" screen instead of sample data; each is replaced by a real dashboard as its tools go live.
 */
export const dashboards: Record<RoleKey, ComponentType<{ section: string }>> = {
  "member": MemberDashboard,
  "street-leader": pending("street-leader"),
  "ward-leader": pending("ward-leader"),
  "state-coordinator": StateCoordinatorDashboard,
  "country-coordinator": pending("country-coordinator"),
  "creator": pending("creator"),
  "vendor": pending("vendor"),
  "aspirant": pending("aspirant"),
  "national": NationalDashboard,
  "finance": FinanceDashboard,
  "safeguarding": SafeguardingDashboard,
  "dpo": pending("dpo"),
  "call-centre": pending("call-centre"),
  "shopper": pending("shopper"),
  "shop-ops": pending("shop-ops"),
  "delivery": pending("delivery"),
};
