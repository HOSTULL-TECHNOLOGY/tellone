import "@/styles/participate.css";
import Link from "next/link";
import { localeParams } from "@/lib/meta";
import { href } from "@/lib/i18n";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { Faq, Notice, PageHeader, Section } from "@/components/ui/Page";
import { VolunteerForm } from "@/components/participate/VolunteerForm";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor(
  "/groups",
  "Volunteer with TBH One — offer your time and skills",
  "Volunteer with TBH One: voter education, events, media, technology, translation, member support and community projects, in person or online, in your state.",
);

export default async function GroupsPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  const L = (p: string) => href(locale, p);
  return (
    <>
      <PageHeader
        locale={locale}
        crumbs={[{ label: "Get Involved" }, { label: "Volunteer" }]}
        title="Volunteer with TBH One"
        answer="Give a few hours a week, or a full day when it counts: voter education and Tell One conversations, events, media, technology, translation, member support or community projects, in person or online. Tell us how you would like to help and the TBH One team will contact you. You do not need an account to volunteer, and volunteering is open to everyone aged 18 or over."
      />
      <Section title="Volunteer form">
        <div className="split">
          <VolunteerForm privacyHref={L("/privacy")} />
          <div className="stack-lg">
            <div className="card">
              <h3>Want a bigger role?</h3>
              <p className="muted">When you are ready, lead your street or ward, or apply for a role from your member dashboard.</p>
              <Link href={L("/street-leaders")} className="btn btn-sm btn-ghost">
                Street leaders
              </Link>{" "}
              <Link href={L("/careers/ward-leaders")} className="btn btn-sm btn-ghost">
                Ward leaders
              </Link>
            </div>
            <Notice title="Volunteer and support groups are coming">
              Groups for traders, drivers, students, professionals, faith communities and more will open on the member platform. Volunteers will be invited to join the groups near them.
            </Notice>
          </div>
        </div>
      </Section>
      <Section alt narrow>
        <Faq
          items={[
            { q: "Do I need to be a member to volunteer?", a: "No. Anyone aged 18 or over can volunteer. If you are a member, sign in first and your details are filled in for you." },
            { q: "What happens to my details?", a: "TBH One keeps them to contact you about volunteering. They are not shared with any other organisation. Members can download or delete their data from the member dashboard at any time." },
            { q: "Are volunteers paid?", a: "Volunteering is unpaid. Paid and project-based roles are listed on the Jobs page, and leaders are paid only for verified work at a published rate." },
          ]}
        />
      </Section>
    </>
  );
}
