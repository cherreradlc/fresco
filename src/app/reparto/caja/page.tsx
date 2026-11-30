"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** "Mi caja" ahora es parte de "Mi día": esta dirección lleva ahí. */
export default function Caja() {
  const router = useRouter();
  useEffect(() => router.replace("/reparto/resumen"), [router]);
  return <div className="min-h-[100svh]" aria-busy="true" />;
}
