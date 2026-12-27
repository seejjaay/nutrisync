"use client";

export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <main id="main" className="mx-auto max-w-xl px-5 py-20">
      <h1>This didn&apos;t load</h1>
      <p className="mt-3 text-muted">Check your connection, then try again. Nothing you saved is lost.</p>
      <button type="button" className="btn btn-primary mt-6" onClick={retry}>Try again</button>
    </main>
  );
}
