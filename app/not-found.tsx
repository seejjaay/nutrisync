export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-xl px-5 py-20">
      <h1>That page isn&apos;t here</h1>
      <p className="mt-3 text-muted">The link may be old, or you may not have access to it.</p>
      {/* A full load, so this works from either mode. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="btn btn-primary mt-6">Go to NutriSync</a>
    </main>
  );
}
