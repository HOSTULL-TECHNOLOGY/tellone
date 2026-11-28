import Link from "next/link";
import type { ReactNode } from "react";
import { href, type Locale } from "@/lib/i18n";
import { Notice, PageHeader, Section, type Crumb } from "./Page";

/**
 * A public section that is not live yet. It explains what will be here and offers what already works, and never shows
 * sample content in the meantime.
 */
export function ComingSoonPage({
  locale,
  crumbs,
  title,
  answer,
  notice,
  links = [],
  children,
}: {
  locale: Locale;
  crumbs: Crumb[];
  title: string;
  answer: string;
  notice: string;
  links?: { label: string; path: string; primary?: boolean }[];
  children?: ReactNode;
}) {
  return (
    <>
      <PageHeader locale={locale} crumbs={crumbs} title={title} answer={answer} />
      <Section narrow>
        <Notice tone="info" title="Coming soon">
          {notice}
        </Notice>
        {links.length > 0 && (
          <div className="form-actions" style={{ marginTop: "var(--s4)" }}>
            {links.map((l) => (
              <Link key={l.path} href={href(locale, l.path)} className={`btn ${l.primary ? "btn-primary" : "btn-outline"}`}>
                {l.label}
              </Link>
            ))}
          </div>
        )}
        {children}
      </Section>
    </>
  );
}
