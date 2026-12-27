"use client";

import Script from "next/script";

// Jacko (Melantha's cat) replaces the mouse pointer across the whole site.
// The engine is a self-contained script in public/jacko-cursor/; it only
// activates for fine pointers and leaves touch devices untouched.
export default function JackoCursor() {
  return <Script src="/jacko-cursor/jacko-cursor.js" strategy="afterInteractive" />;
}
