import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/lib/auth";
import GenieChat from "./genie-chat";

export default function ChatPage() {
  return (
    <main className="min-h-screen bg-[#fffaf3] px-4 py-6 text-[#25251f] sm:px-8">
      <header className="mx-auto flex max-w-7xl items-center justify-between">
        <Link className="text-xl font-black tracking-tight" href="/">
          twiggy<span className="text-[#e85d2a]">.</span>
        </Link>
        <Link className="rounded-full px-4 py-2 text-sm font-semibold hover:bg-white" href="/profile">Profile</Link>
      </header>
      <section className="mx-auto mt-8 max-w-7xl">
        <Suspense fallback={<p className="text-sm text-[#77756d]">Loading your food companion…</p>}>
          <ChatContent />
        </Suspense>
      </section>
    </main>
  );
}

async function ChatContent() {
  const user = await getUser();
  if (!user) {
    redirect("/login");
  }
  if (!user.profile) {
    redirect("/profile");
  }

  return (
    <>
      <div>
        <p className="text-sm font-bold uppercase tracking-[0.17em] text-[#ae5533]">Your food companion</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">Chat with Genie</h1>
        <p className="mt-2 text-[#77756d]">
          Picks for {user.profile.city}, with your {user.profile.diet} preferences in mind. Signed in as {user.email}.
        </p>
      </div>
      <GenieChat />
    </>
  );
}
