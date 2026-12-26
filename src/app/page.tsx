import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#fffaf3] px-6 py-10 text-[#25251f] sm:px-10">
      <div className="mx-auto flex max-w-6xl items-center justify-between">
        <Link className="text-xl font-black tracking-tight" href="/">twiggy<span className="text-[#e85d2a]">.</span></Link>
        <nav className="flex items-center gap-3 text-sm font-semibold">
          <Link className="rounded-full px-4 py-2 hover:bg-white" href="/login">Log in</Link>
          <Link className="rounded-full bg-[#25251f] px-4 py-2 text-white hover:bg-[#48483f]" href="/signup">Create account</Link>
        </nav>
      </div>
      <section className="mx-auto grid min-h-[75vh] max-w-6xl items-center gap-12 py-16 md:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="mb-5 inline-flex rounded-full border border-[#e7d8c6] bg-white px-4 py-2 text-sm font-bold text-[#a8492b]">Good food, thoughtful choices</p>
          <h1 className="max-w-2xl text-5xl font-black leading-[1.04] tracking-tight sm:text-7xl">Your cravings, <span className="text-[#e85d2a]">considered.</span></h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-[#67665e]">Find dishes that fit your diet, allergies, budget, and the moment. Twiggy keeps every order choice yours.</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link className="rounded-full bg-[#e85d2a] px-6 py-3 font-bold text-white shadow-sm hover:bg-[#cf4e21]" href="/signup">Get started</Link>
            <Link className="rounded-full border border-[#ded3c4] bg-white px-6 py-3 font-bold hover:bg-[#fff3e5]" href="/chat">Meet Genie</Link>
          </div>
          <p className="mt-8 text-sm text-[#87867e]">Bengaluru · Mumbai · Delhi · Hyderabad · Chennai · Pune</p>
        </div>
        <div className="relative mx-auto w-full max-w-md">
          <div className="rounded-[2rem] bg-[#fae8d5] p-5 shadow-[0_30px_90px_-40px_rgba(74,54,33,0.42)]">
            <div className="rounded-[1.5rem] bg-white p-6">
              <div className="flex items-start justify-between">
                <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#aaa69c]">Your food, your rules</p><p className="mt-2 text-2xl font-black">A little more you.</p></div>
                <span className="rounded-full bg-[#e8f4e3] px-3 py-1 text-xs font-bold text-[#4c7549]">Personalized</span>
              </div>
              <div className="mt-7 space-y-3">
                <div className="flex items-center gap-4 rounded-2xl bg-[#fffaf3] p-4"><span className="grid size-12 place-items-center rounded-xl bg-[#f7dfb4] text-2xl">🥗</span><div><p className="font-bold">Diet-aware picks</p><p className="text-sm text-[#85837b]">Veg, Jain, egg-friendly & more</p></div></div>
                <div className="flex items-center gap-4 rounded-2xl bg-[#fffaf3] p-4"><span className="grid size-12 place-items-center rounded-xl bg-[#f6dfd1] text-2xl">🌶️</span><div><p className="font-bold">Allergy guardrails</p><p className="text-sm text-[#85837b]">Your restrictions checked in code</p></div></div>
                <div className="flex items-center gap-4 rounded-2xl bg-[#fffaf3] p-4"><span className="grid size-12 place-items-center rounded-xl bg-[#e7e8d5] text-2xl">🧾</span><div><p className="font-bold">You confirm every order</p><p className="text-sm text-[#85837b]">Preview first, place only when ready</p></div></div>
              </div>
            </div>
            <div className="mx-auto mt-4 w-fit rounded-full bg-[#25251f] px-5 py-2 text-sm font-semibold text-white">Made for your kind of hungry</div>
          </div>
        </div>
      </section>
    </main>
  );
}
