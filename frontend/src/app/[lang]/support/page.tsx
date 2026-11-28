import "@/styles/participate.css";
import Link from "next/link";
import { localeParams } from "@/lib/meta";
import { ApplyForm } from "@/components/participate/ApplyForm";
import { href } from "@/lib/i18n";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { Faq, PageHeader, Section } from "@/components/ui/Page";
import { OpenChatButton } from "@/components/participate/Support";

export const generateStaticParams = localeParams;
export const generateMetadata = metaFor(
  "/support",
  "Support — open a ticket or check its status",
  "Get help with membership, project funding, Shop orders, Impact Points, leader roles and events. Open a support ticket and check its status with your ticket number.",
);

export default async function SupportPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  const L = (p: string) => href(locale, p);
  return (
    <>
      <PageHeader
        locale={locale}
        crumbs={[{ label: "Support" }]}
        title="Support"
        answer="Get help with your membership, your account, a project, a leader role or anything else about TBH One. Ask the TBH One AI assistant for an answer straight away, or contact the team by email, WhatsApp or a free phone call. For anything unsafe, use Report a problem instead."
        actions={<OpenChatButton />}
      />
      <Section>
        <ApplyForm fields={[]} submitLabel="Open a support ticket" successTitle="" successText="" refPrefix="TKT" kind="support" />
      </Section>
      <Section alt narrow>
        <Faq
          items={[
            { q: "Is this for safety problems?", a: "No — for harassment, threats, fraud, vote-buying or anything unsafe, use Report a problem so it reaches the safeguarding team quickly." },
            { q: "Can I reset my password here?", a: "Yes: use Forgot password on the sign-in page. We email you a link to choose a new password." },
          ]}
        />
        <p className="small muted">
          Safety concern? <Link href={L("/report")}>Report a problem</Link>
        </p>
      </Section>
    </>
  );
}
