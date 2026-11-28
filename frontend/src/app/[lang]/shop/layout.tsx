import { notFound } from "next/navigation";
import "@/styles/shop.css";
import "@/styles/participate.css";
import { isLocale } from "@/lib/i18n";

/** Shop section. The shop is not open yet, so there is no shop sub-navigation (cart, orders, coupons). */
export default async function ShopLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <>{children}</>;
}
