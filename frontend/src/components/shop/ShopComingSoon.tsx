import Link from "next/link";
import { href, type Locale } from "@/lib/i18n";
import { products } from "@/data/shop";
import { Notice, PageHeader, Section } from "@/components/ui/Page";
import { Photo } from "./ProductPhoto";

/**
 * Every shop address shows this until the shop is connected to a real order system and payment provider. It shows the
 * merch that is coming (the client's photos and names) and nothing that would need real data: no prices, stock, cart,
 * coupons or orders.
 */
export function ShopComingSoon({ locale, crumb }: { locale: Locale; crumb?: string }) {
  const L = (p: string) => href(locale, p);
  const withPhotos = products.filter((p) => p.images?.length);
  return (
    <>
      <PageHeader
        locale={locale}
        crumbs={crumb ? [{ label: "Shop", path: "/shop" }, { label: crumb }] : [{ label: "Shop" }]}
        title="The TBH One Shop opens soon"
        kicker="Wear the promise: we will not steal your money."
        answer="Official TBH One merch — T-shirts, caps, key holders, wristbands, banners and stickers — will be sold here, with member discounts, ward packs and delivery to all 36 states and the FCT. Ordering opens once payments and delivery are connected. Until then nothing can be bought or paid for on this website."
        actions={
          <Link href={L("/join")} className="btn btn-primary btn-lg">
            Join TBH One free
          </Link>
        }
      />
      <Section title="Coming to the shop" intro="Designs approved for the first print runs. Prices are published when ordering opens.">
        <ul className="pj-grid" role="list">
          {withPhotos.map((p) => (
            <li key={p.slug}>
              <figure className="panel" style={{ margin: 0 }}>
                <Photo img={p.images![0]} />
                <figcaption style={{ marginTop: "var(--s2)" }}>
                  <strong>{p.name}</strong>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Section>
      <Section alt narrow>
        <Notice title="Has someone asked you to pay for TBH One merch?">
          TBH One does not sell merch anywhere yet, online or in person. If someone asks you to pay, please <Link href={L("/report")}>report it</Link>.
        </Notice>
      </Section>
    </>
  );
}
