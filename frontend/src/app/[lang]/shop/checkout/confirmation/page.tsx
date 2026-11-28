import { localeParams } from "@/lib/meta";
import { localeOf, metaFor } from "@/components/participate/pageKit";
import { ShopComingSoon } from "@/components/shop/ShopComingSoon";

/** The shop is not open yet: this address shows the "opens soon" page (no prices, cart, payments or orders). */
export const generateStaticParams = localeParams;
export const generateMetadata = metaFor("/shop/checkout/confirmation", "Order confirmation — TBH One Shop", "Official TBH One merch is coming to the TBH One Shop, with member discounts and delivery to all 36 states and the FCT. Ordering opens once payments and delivery are connected.", { noindex: true });

export default async function ShopPage({ params }: { params: Promise<{ lang: string }> }) {
  const locale = await localeOf(params);
  return <ShopComingSoon locale={locale} crumb="Order confirmation" />;
}
