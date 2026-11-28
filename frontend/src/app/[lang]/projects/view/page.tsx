import "@/styles/participate.css";
import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { Breadcrumbs, Section } from "@/components/ui/Page";
import { ProjectDetail } from "@/components/participate/LiveProjects";

/**
 * One published project. Projects are published by the National team after the site is built, so this single page
 * loads the project named in ?slug= from the API in the browser.
 */
export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/projects/view", "TBH One project", "A published TBH One project: its target, money raised, updates and proof of delivery.", { noindex: true });

export default async function ProjectViewPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return (
    <>
      <div className="container">
        <Breadcrumbs locale={locale} items={[{ label: "Get Involved" }, { label: "Fund a Project", path: "/projects" }, { label: "Project" }]} />
      </div>
      <Section narrow>
        <ProjectDetail locale={locale} />
      </Section>
    </>
  );
}
