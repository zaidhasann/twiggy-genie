"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export default function AuthForm({ mode }: { mode: "signup" | "login" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const isSignup = mode === "signup";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Something went wrong.");
        return;
      }
      router.push("/profile");
      router.refresh();
    } catch {
      setError("Could not reach Twiggy. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#fffaf3] px-5 py-12">
      <section className="w-full max-w-md rounded-3xl border border-[#eee2d1] bg-white p-8 shadow-[0_24px_70px_-45px_rgba(74,54,33,0.5)]">
        <Link className="font-black tracking-tight" href="/">twiggy<span className="text-[#e85d2a]">.</span></Link>
        <p className="mt-8 text-sm font-bold uppercase tracking-[0.17em] text-[#ae5533]">{isSignup ? "Welcome to Twiggy" : "Welcome back"}</p>
        <h1 className="mt-2 text-3xl font-black">{isSignup ? "Create your account" : "Log in"}</h1>
        <p className="mt-2 text-sm leading-6 text-[#77756d]">Your dietary choices and allergy checks stay attached to your account.</p>
        <form className="mt-7 space-y-4" onSubmit={submit}>
          <label className="block text-sm font-semibold">Email
            <input className="mt-2 w-full rounded-xl border border-[#e5ddcf] px-4 py-3 outline-none focus:border-[#e85d2a]" name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <label className="block text-sm font-semibold">Password
            <input className="mt-2 w-full rounded-xl border border-[#e5ddcf] px-4 py-3 outline-none focus:border-[#e85d2a]" name="password" type="password" autoComplete={isSignup ? "new-password" : "current-password"} required minLength={8} maxLength={128} />
          </label>
          {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{error}</p>}
          <button className="w-full rounded-full bg-[#e85d2a] px-5 py-3 font-bold text-white disabled:opacity-60" type="submit" disabled={pending}>
            {pending ? "Please wait…" : isSignup ? "Create account" : "Log in"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-[#77756d]">
          {isSignup ? "Already have an account? " : "New to Twiggy? "}
          <Link className="font-bold text-[#ae5533] underline" href={isSignup ? "/login" : "/signup"}>{isSignup ? "Log in" : "Sign up"}</Link>
        </p>
      </section>
    </main>
  );
}
