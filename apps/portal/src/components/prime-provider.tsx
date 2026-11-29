"use client";

import { PrimeReactProvider } from "primereact/api";
import type { ReactNode } from "react";

/** PrimeReact config for the whole app. Theme CSS is linked in the root layout. */
export function PrimeProvider({ children }: { children: ReactNode }) {
  return <PrimeReactProvider value={{ ripple: true }}>{children}</PrimeReactProvider>;
}
