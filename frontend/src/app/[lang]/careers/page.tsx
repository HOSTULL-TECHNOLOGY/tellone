import "@/styles/participate.css";
import "@/styles/careers.css";
import { CPhoto } from "@/components/careers/WardLeaderInfo";
import Link from "next/link";
import { Briefcase, Globe2, MapPin, PenTool } from "lucide-react";
import { localeParams } from "@/lib/meta";
import { href } from "@/lib/i18n";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { PageHeader, Section } from "@/components/ui/Page";
import { contactLine, hubNote, hubRoles, WAVE, whyRegister } from "@/data/careers";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor(
  "/careers",
  "TBH One Careers — ward leaders, street leaders, coordinators and creators",
  "TBH One Careers: ward leaders for all 8,809 wards (applications open soon), street leaders, 200+ country coordinators, and roles for creators, translators and associates. Register free first.",
);

const icons = [MapPin, Briefcase, Globe2, PenTool];

export default async function CareersHub({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  const L = (p: string) => href(locale, p);
  return (
    <>
      <PageHeader
        aside={<CPhoto name="23-careers-village-meeting" className="cw-head-photo" eager />}
        locale={locale}
        crumbs={[{ label: "Opportunities" }, { label: "Careers" }]}
        title="TBH One Careers"
        kicker="Lead where you live. Get paid for the work you deliver."
        answer={`TBH One will recruit one ward leader for each of Nigeria’s ${WAVE.wards.toLocaleString("en-NG")} electoral wards; online applications open on the new member platform soon. Street leaders, country coordinators, creators, translators and associates can already apply: join free, then apply from your member dashboard. ${whyRegister}`}
      />
      <Section title="Roles">
        <ul className="ch-roles" role="list">
          {hubRoles.map((r, i) => {
            const Icon = icons[i];
            const open = r.status.startsWith("Open");
            return (
              <li key={r.role} className={i === 0 ? "ch-role ch-role-main" : "ch-role"}>
                <Icon size={26} aria-hidden />
                <div>
                  <h3>{r.role}</h3>
                  <p className="small">{r.places}</p>
                  <p className={`chip ${open ? "chip-ok" : "chip-soon"}`}>{r.status}</p>
                </div>
                <Link href={L(r.path)} className={`btn ${i === 0 ? "btn-primary" : "btn-outline"}`}>
                  {r.button}
                </Link>
              </li>
            );
          })}
        </ul>
        <p className="ch-note">
          <strong>{hubNote}</strong> <Link href={L("/join")}>Register free</Link>
        </p>
      </Section>
      <Section alt title="Ward leaders" intro="One ward leader for each ward.">
        <div className="ch-wave">
          <p>Online applications for ward leaders open on the new member platform soon. Join free now so you are ready to apply.</p>
          <div className="form-actions">
            <Link href={L("/join")} className="btn btn-primary">
              Join TBH One free
            </Link>
            <Link href={L("/careers/ward-leaders")} className="btn btn-outline">
              About the ward leader role
            </Link>
          </div>
        </div>
        <p className="small muted ap-contact">
          {contactLine.tollFree} · {contactLine.whatsapp} · {contactLine.email}
        </p>
      </Section>
    </>
  );
}
