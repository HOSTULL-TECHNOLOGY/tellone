"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { signOut } from "@/lib/auth";
import { FormSuccess } from "@/components/ui/Form";

/**
 * Ends the session on the server and in this browser (in case the user arrived here directly) and confirms sign-out.
 * signOut() clears this browser's session straight away; the confirmation appears only after that, never before.
 */
export function SignedOut() {
  const [cleared, setCleared] = useState(false);
  const [deleted, setDeleted] = useState(false);
  useEffect(() => {
    const done = signOut();
    setDeleted(new URLSearchParams(window.location.search).get("account") === "deleted");
    setCleared(true);
    void done;
  }, []);
  if (!cleared) return <div className="auth-card" aria-busy="true" />;
  return (
    <div className="auth-card form-grid">
      {deleted ? (
        <FormSuccess title="Your account has been deleted">Your personal data has been removed and you are signed out everywhere. You are welcome to join again at any time.</FormSuccess>
      ) : (
        <FormSuccess title="You're signed out">On a shared phone, also close the browser tab.</FormSuccess>
      )}
      <div className="form-actions">
        <Link href="/" className="btn btn-primary">
          Back to the website
        </Link>
        <Link href="/login" className="btn btn-outline">
          Sign in again
        </Link>
      </div>
    </div>
  );
}
