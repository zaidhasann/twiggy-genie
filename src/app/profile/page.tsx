import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUser } from "@/lib/auth";
import ProfileForm from "./profile-form";

export default function ProfilePage() {
  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-12">
      <div className="mx-auto max-w-3xl">
        <Suspense fallback={<p className="text-sm text-[#77756d]">Loading your profile…</p>}>
          <ProfileContent />
        </Suspense>
      </div>
    </main>
  );
}

async function ProfileContent() {
  const user = await getUser();
  if (!user) {
    redirect("/login");
  }

  return (
    <>
      <p className="text-sm font-bold uppercase tracking-[0.17em] text-[#ae5533]">Your account</p>
      <h1 className="mt-2 text-4xl font-black">Food that fits you.</h1>
      <p className="mt-3 text-[#77756d]">Signed in as {user.email}. Set your food preferences before chatting with Genie.</p>
      <ProfileForm initialProfile={user.profile} />
    </>
  );
}
