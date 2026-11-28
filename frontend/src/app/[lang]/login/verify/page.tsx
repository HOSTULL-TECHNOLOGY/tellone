import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/lib/i18n";
import { localeParams, pageMeta } from "@/lib/meta";
import { Breadcrumbs } from "@/components/ui/Page";
import { CodeVerifyForm } from "@/components/auth/VerifyForms";
import { href } from "@/lib/i18n";

export const generateStaticParams = localeParams;
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  return pageMeta(lang as Locale, "/login/verify", "Enter your code", "Sign in to TBH One with a code sent by SMS.", { noindex: true });
}

export default async function VerifyPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <div className="auth-page pattern">
      <div className="container container-narrow">
        <Breadcrumbs locale={lang} items={[{ label: "Sign in", path: "/login" }, { label: "Enter your code" }]} />
        <h1>Enter your code</h1>
        <p className="muted">Sign in with a 6-digit code sent by SMS to the number you confirmed on your account.</p>
        <CodeVerifyForm loginHref={href(lang, "/login")} />
      </div>
    </div>
  );
}
