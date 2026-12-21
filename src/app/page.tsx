import Link from "next/link";
export default function Home() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <section className="w-full max-w-lg rounded-3xl border border-emerald-950/10 bg-white p-10">
        <p className="text-2xl font-semibold tracking-tight text-emerald-900">hearly.</p>
        <h1 className="mt-12 text-3xl font-semibold tracking-tight">Development environment</h1>
        <p className="mt-3 leading-relaxed text-slate-600">The application foundation is being built. Customer feedback is not enabled yet.</p>
      <Link href="/account" className="primary mt-6">Business owner sign in</Link>
      <p className="mt-4"><Link href="/privacy" className="text-link">Manage your feedback receipt</Link></p></section>
    </main>
  );
}
