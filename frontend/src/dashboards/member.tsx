"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, Circle, Download, Printer } from "lucide-react";
import { DashboardShell } from "@/components/dashboard/Shell";
import { Grid, Kpis, Panel } from "@/components/dashboard/kit";
import { CopyButton } from "@/components/ui/Interactive";
import { EmptyState, Notice } from "@/components/ui/Page";
import { DataTable } from "@/components/ui/DataTable";
import { EmailNotice, ProfileAndPrivacy } from "@/components/member/Profile";
import { RoleApplications } from "@/components/member/RoleApplications";
import { memberRef, type AccountUser } from "@/lib/auth";
import { api, errorMessage } from "@/lib/api";
import { roleByKey } from "@/data/roles";
import { site } from "@/config/site";
import { download, fmtDate } from "./field/common";

/** GET /me/dashboard */
type Dashboard = {
  referrals: { count: number; code: string; items: { first_name: string; state: string | null; joined_at: string | null }[] };
  campaign: { phase: string; promotions_allowed: boolean };
};

function useDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Dashboard>("/me/dashboard")
      .then(setData)
      .catch((e) => setError(errorMessage(e)));
  }, []);
  return { data, error };
}

export default function MemberDashboard({ section }: { section: string }) {
  return <DashboardShell role="member" section={section}>{(user) => <MemberScreens section={section} user={user} />}</DashboardShell>;
}

function MemberScreens({ section, user }: { section: string; user: AccountUser }) {
  switch (section) {
    case "referrals":
      return <Referrals user={user} />;
    case "id-card":
      return <IdCard user={user} />;
    case "apply":
      return <RoleApplications user={user} />;
    case "settings":
      return <ProfileAndPrivacy user={user} />;
    case "points":
      return <ComingSoon title="Impact Points" text="Impact Points will be recorded for verified actions: bringing members, attending events and finishing projects. Your points will appear here once verified actions go live." />;
    case "giveaway":
      return <ComingSoon title="Daily giveaway" text="The daily giveaway is not open yet. When it opens, entry will be free, and it will never depend on how anyone votes. All giveaways stop at the campaign cut-off." />;
    case "benefits":
      return <ComingSoon title="Benefits" text="Training, job and business opportunities for members will be listed here as they are confirmed." />;
    case "events":
      return <ComingSoon title="Events near me" text="Events and village meetings in your area will be listed here, with reminders, once the events calendar goes live." />;
    case "projects":
      return <ComingSoon title="My funded projects" text="When online project funding opens, every contribution you make will be listed here with its receipt and how the money was spent." />;
    case "tell-one":
      return <ComingSoon title="Tell One log" text="A simple log of the relatives and friends you have talked to is on its way. Until then, keep the conversations going." />;
    case "groups":
      return <ComingSoon title="Groups" text="Volunteer and support groups near you will be listed here once groups open on the platform." />;
    default:
      return <Today user={user} />;
  }
}

function ComingSoon({ title, text }: { title: string; text: string }) {
  return (
    <Panel title={title}>
      <Notice tone="info" title="Coming soon">
        {text}
      </Notice>
    </Panel>
  );
}

const FIRST_ACTION: Record<string, { kind: string; title: string; text: string; cta: string; path: string }> = {
  tell: { kind: "Tell One", title: "Call one relative at home", text: "Share why ‘We will not steal your money’ matters to your family, and help them check their voter registration with INEC.", cta: "Voter information", path: "/voter-info" },
  bring: { kind: "Bring One", title: "Bring one friend who is on the fence", text: "Send your personal link to one friend and help them join TBH One for free.", cta: "Get my link", path: "/dashboard/member/referrals" },
  help: { kind: "Help One", title: "Offer your skills", text: "Help one person or community. Leaders, creators, translators and partners are vetted and added to the team.", cta: "Apply for a role", path: "/dashboard/member/apply" },
};

/* MB-1 */
function Today({ user }: { user: AccountUser }) {
  const { data } = useDashboard();
  const action = user.firstAction ? FIRST_ACTION[user.firstAction] : null;
  const extraRoles = user.roles.filter((r) => r !== "member").map((r) => roleByKey(r)?.short ?? r);
  const steps = [
    { done: user.emailVerified, text: "Confirm your email address", path: "/dashboard/member/settings" },
    { done: !!user.firstAction, text: "Choose your first action: Tell One, Bring One or Help One", path: "/dashboard/member/settings" },
    { done: (data?.referrals.count ?? 0) > 0, text: "Bring your first friend with your personal link", path: "/dashboard/member/referrals" },
    { done: false, text: "Download your member ID card", path: "/dashboard/member/id-card" },
  ];
  return (
    <>
      <EmailNotice user={user} />
      <section className="today-card bubble">
        {action ? (
          <>
            <p className="today-kind">Your first action · {action.kind}</p>
            <h2>{action.title}</h2>
            <p>{action.text}</p>
            <Link href={action.path} className="btn btn-primary">
              {action.cta}
            </Link>
          </>
        ) : (
          <>
            <p className="today-kind">Welcome, {user.firstName}</p>
            <h2>Choose the action you will take first</h2>
            <p>Tell One relative at home, Bring One friend who is on the fence, or Help One person or community.</p>
            <Link href="/dashboard/member/settings" className="btn btn-primary">
              Choose my first action
            </Link>
          </>
        )}
      </section>
      <Kpis
        items={[
          { label: "Member ID", value: memberRef(user.id) },
          { label: "Member since", value: user.joinedAt ? fmtDate(user.joinedAt) : "–" },
          { label: "People I brought", value: data ? data.referrals.count.toLocaleString("en-NG") : "…" },
          { label: "My roles", value: extraRoles.length ? extraRoles.join(", ") : "Member" },
        ]}
      />
      <Panel title="Getting started">
        <ul className="rows">
          {steps.map((s) => (
            <li key={s.text}>
              <span className="row-main">
                <strong>
                  {s.done ? <CheckCircle2 size={16} aria-label="Done" /> : <Circle size={16} aria-label="To do" />} {s.text}
                </strong>
              </span>
              {!s.done && (
                <Link className="btn btn-sm btn-ghost" href={s.path}>
                  Go
                </Link>
              )}
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

/* MB-4 */
function Referrals({ user }: { user: AccountUser }) {
  const { data, error } = useDashboard();
  const link = `https://${site.domain}/join?ref=${encodeURIComponent(user.referralCode)}`;
  const msg = `I joined TBH One — Tell One, Bring One, Help One. It's free. Join with my link: ${link}`;
  return (
    <>
      <Panel title="Your personal link">
        <div className="ref-link">
          <code>{link}</code>
          <CopyButton value={link} label="Copy link" />
        </div>
        <div className="form-actions">
          <a className="btn btn-outline" href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener">
            Share on WhatsApp
          </a>
          <CopyButton value={msg} label="Copy message" />
        </div>
        <p className="small muted">People who join with your link are shown below by first name and state only. Referral income is only ever paid for verified work, never for sign-ups alone (GR-7).</p>
      </Panel>
      <Panel title="People you brought">
        {error && <Notice tone="danger" title="Couldn't load the list">{error}</Notice>}
        {!data && !error && <p className="small muted" aria-busy="true">Loading…</p>}
        {data && !data.referrals.items.length && <EmptyState title="Nobody yet" text="Share your link with one friend today." />}
        {data && !!data.referrals.items.length && (
          <DataTable
            rows={data.referrals.items.map((r, i) => ({ ...r, key: i }))}
            rowKey={(r) => String(r.key)}
            caption="Members who joined with your link"
            columns={[
              { key: "first_name", header: "First name", sortable: true },
              { key: "state", header: "State", render: (r) => r.state ?? "–", sortable: true },
              { key: "joined_at", header: "Joined", render: (r) => (r.joined_at ? fmtDate(r.joined_at) : "–"), sortable: true },
            ]}
          />
        )}
      </Panel>
    </>
  );
}

const xml = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] as string);

/* MB-13 */
function IdCard({ user }: { user: AccountUser }) {
  const [svg, setSvg] = useState("");
  const code = memberRef(user.id);
  const place = user.state ? [user.lga, user.state].filter(Boolean).join(", ") : user.country ?? "";
  useEffect(() => {
    QRCode.toString(`TBHONE:${code}`, { type: "svg", margin: 0, color: { dark: "#0f4d02", light: "#ffffff" } }).then(setSvg).catch(() => setSvg(""));
  }, [code]);
  const cardSvg = useMemo(() => {
    const qr = svg.replace(/<svg[^>]*viewBox="([^"]+)"[^>]*>/, '<svg x="430" y="70" width="140" height="140" viewBox="$1">');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="404" viewBox="0 0 640 404"><rect width="640" height="404" rx="28" fill="#157103"/><rect y="390" width="320" height="14" fill="#fd0102"/><rect x="320" y="390" width="320" height="14" fill="#fff"/><text x="40" y="70" font-family="Arial" font-size="30" font-weight="700" fill="#fff">TBH One · Member</text><text x="40" y="170" font-family="Georgia" font-size="40" font-weight="700" fill="#fff">${xml(`${user.firstName} ${user.lastName}`)}</text><text x="40" y="215" font-family="Arial" font-size="22" fill="#e6efe0">${xml(place)}</text><text x="40" y="300" font-family="Arial" font-size="22" fill="#fff">ID ${code}</text><text x="40" y="335" font-family="Arial" font-size="18" fill="#e6efe0">${xml(site.domain)}</text><rect x="420" y="60" width="160" height="160" rx="12" fill="#fff"/>${qr}</svg>`;
  }, [svg, user, code, place]);
  return (
    <Grid>
      <Panel title="Your member ID">
        <div className="idcard">
          <div>
            <img className="idlogo" src="/brand/tbh-one-logo-180.webp" width={64} height={41} alt="TBH One" />
            <p className="idname">
              {user.firstName} {user.lastName}
            </p>
            <p className="idmeta">
              {place}
              {place && <br />}
              ID {code}
            </p>
          </div>
          <div className="idqr" aria-label={`QR code for member ID ${code}`} role="img" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => download(`tbh-one-member-id-${code}.svg`, cardSvg, "image/svg+xml")} disabled={!svg}>
            <Download size={16} aria-hidden /> Download card
          </button>
          <button type="button" className="btn btn-outline" onClick={() => window.print()}>
            <Printer size={16} aria-hidden /> Print
          </button>
        </div>
      </Panel>
      <Panel title="How the card is used">
        <ul className="plain-list">
          <li>Show it at TBH One events and meetings.</li>
          <li>It never contains your phone number, voter&apos;s card details or anything about how you vote.</li>
          <li>Checking a member card online on the Verify page is coming soon.</li>
        </ul>
      </Panel>
    </Grid>
  );
}
