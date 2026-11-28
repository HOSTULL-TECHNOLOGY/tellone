"use client";

import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Notice } from "@/components/ui/Page";
import { site } from "@/config/site";

export type FieldDef = {
  name: string;
  label: string;
  type: "text" | "email" | "tel" | "select" | "textarea" | "checkboxes" | "check" | "url" | "number";
  required?: boolean;
  options?: string[];
  hint?: string;
  placeholder?: string;
  span?: boolean; // full width in a two-column grid
};

/**
 * Application and enquiry forms (jobs, partners, vendors, creators, translators, street leaders, contact, …) are not
 * connected to the TBH One platform yet. Instead of a form that pretends to submit, this shows how to reach the team
 * today and points to the two applications that do work: roles from the member dashboard, and volunteering.
 * The props describe the future form and are kept so the pages do not change when it is connected.
 */
export function ApplyForm({ submitLabel }: { fields: FieldDef[]; submitLabel: string; successTitle: string; successText: string; refPrefix: string; kind: string }) {
  const c = site.contact;
  return (
    <div className="form-panel">
      <Notice tone="info" title="This form opens soon">
        Online forms like &ldquo;{submitLabel}&rdquo; are being connected to the TBH One platform. Until then, please contact the team directly.
      </Notice>
      <ul className="plain-list">
        {c.email && (
          <li>
            <Mail size={16} aria-hidden /> Email <a href={`mailto:${c.email}`}>{c.email}</a>
          </li>
        )}
        {c.whatsappNumber && (
          <li>
            <MessageCircle size={16} aria-hidden /> WhatsApp{" "}
            <a href={`https://wa.me/${c.whatsappNumber}`} target="_blank" rel="noopener">
              {c.whatsappDisplay}
            </a>
          </li>
        )}
        {c.tollFree && (
          <li>
            <Phone size={16} aria-hidden /> Free call <a href={`tel:${c.tollFreeTel}`}>{c.tollFree}</a>
          </li>
        )}
      </ul>
      <p className="small">
        Already a member? Apply for leader, creator, vendor or aspirant roles from <Link href="/dashboard/member/apply">your member dashboard</Link>, or <Link href="/groups">volunteer with TBH One</Link>.
      </p>
    </div>
  );
}
