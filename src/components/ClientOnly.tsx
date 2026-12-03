"use client";

import dynamic from "next/dynamic";

/** The app reads localStorage and the URL fragment while starting, so it renders only in the browser. */
function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center" role="status">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" aria-label="Loading" />
    </div>
  );
}

export const AppClient = dynamic(() => import("./App"), { ssr: false, loading: Loading });
export const SharedViewClient = dynamic(() => import("./SharedView"), { ssr: false, loading: Loading });
