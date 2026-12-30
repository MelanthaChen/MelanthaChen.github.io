"use client";

import Script from "next/script";
import { useEffect, useState } from "react";

// Keep the portfolio's existing cursor as the default. The new, independent
// fluid renderer is available across the portfolio with ?cursor=fluid.
// ?cursor=classic restores the original within the same browser tab.
export default function JackoCursor() {
  const [engine, setEngine] = useState<"classic" | "fluid" | "jacko" | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("cursor");
    const requestedCoat = params.get("coat");
    let selected: "classic" | "fluid" = "classic";
    try {
      if (requested === "fluid" || requested === "classic") {
        sessionStorage.setItem("jacko-cursor-engine", requested);
        selected = requested;
      } else if (sessionStorage.getItem("jacko-cursor-engine") === "fluid") {
        selected = "fluid";
      }
    } catch {
      if (requested === "fluid") selected = "fluid";
    }
    let coat = requestedCoat === "jacko";
    try {
      if (requestedCoat === "jacko" || requestedCoat === "black") sessionStorage.setItem("jacko-fluid-coat", requestedCoat);
      else coat = sessionStorage.getItem("jacko-fluid-coat") === "jacko";
    } catch {}
    setEngine(selected === "fluid" && coat ? "jacko" : selected);
  }, []);
  if (engine === null) return null;
  return (
    <Script
      src={engine === "jacko" ? "/jacko-cursor/fluid-cursor-jacko.js?v=paintlaser11" : engine === "fluid" ? "/jacko-cursor/fluid-cursor.js?v=laser11" : "/jacko-cursor/jacko-cursor.js"}
      strategy="afterInteractive"
    />
  );
}
