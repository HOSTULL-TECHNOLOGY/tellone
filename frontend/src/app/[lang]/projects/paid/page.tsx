import "@/styles/participate.css";
import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { Breadcrumbs, Section } from "@/components/ui/Page";
import { PaymentResult } from "@/components/participate/PaymentResult";

/** Paystack sends contributors back here (?reference=TBHP-…) after paying. */
export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/projects/paid", "Your TBH One contribution", "The result of your contribution to a TBH One project, with your receipt.", { noindex: true });

export default async function PaidPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <>
      <div className="container">
        <Breadcrumbs locale={locale} items={[{ label: "Get Involved" }, { label: "Fund a Project", path: "/projects" }, { label: "Your contribution" }]} />
      </div>
      <Section narrow>
        <PaymentResult locale={locale} />
      </Section>
    </>
  );
}
