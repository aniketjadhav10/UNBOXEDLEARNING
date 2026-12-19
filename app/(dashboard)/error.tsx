'use client';

import Link from 'next/link';

export default function DashboardError({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="mx-auto max-w-md py-12 text-center">
      <h2 className="text-lg font-bold text-gray-900">This page could not load</h2>
      <p className="mt-2 text-sm text-gray-600">Please try again or return to today's tasks.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-3">
        <button onClick={reset} className="min-h-11 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white">Try again</button>
        <Link href="/" className="min-h-11 rounded-lg border border-gray-200 px-4 py-3 text-sm font-semibold">Today</Link>
      </div>
    </div>
  );
}
