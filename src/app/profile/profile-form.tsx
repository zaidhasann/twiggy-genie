"use client";

import { useState, type FormEvent } from "react";
import { CITIES, DIETS } from "@/lib/validation";
import type { Profile } from "@/lib/profile-types";

export default function ProfileForm({ initialProfile }: { initialProfile: Profile | null }) {
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);
    setPending(true);
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          city: formData.get("city"),
          address: formData.get("address"),
          diet: formData.get("diet"),
          allergens: String(formData.get("allergens") ?? "")
            .split(",")
            .map((item) => item.trim().toLowerCase())
            .filter(Boolean),
          budget: formData.get("budget") ? Number(formData.get("budget")) : null,
        }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(result.error ?? "Could not save your profile.");
        return;
      }
      setSaved(true);
    } catch {
      setError("Could not reach Twiggy. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mt-8 grid gap-5 rounded-3xl border border-[#eee2d1] bg-white p-6 sm:grid-cols-2 sm:p-8" onSubmit={submit}>
      <label className="text-sm font-semibold">City
        <select className="mt-2 w-full rounded-xl border border-[#e5ddcf] bg-white px-4 py-3" name="city" defaultValue={initialProfile?.city ?? "Bengaluru"}>
          {CITIES.map((city) => <option key={city} value={city}>{city}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold">Diet
        <select className="mt-2 w-full rounded-xl border border-[#e5ddcf] bg-white px-4 py-3" name="diet" defaultValue={initialProfile?.diet ?? "veg"}>
          {DIETS.map((diet) => <option key={diet} value={diet}>{diet}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold sm:col-span-2">Delivery address
        <input className="mt-2 w-full rounded-xl border border-[#e5ddcf] px-4 py-3" name="address" defaultValue={initialProfile?.address ?? ""} placeholder="Address or neighborhood" maxLength={300} />
      </label>
      <label className="text-sm font-semibold sm:col-span-2">Allergens <span className="font-normal text-[#88867e]">(comma-separated)</span>
        <input className="mt-2 w-full rounded-xl border border-[#e5ddcf] px-4 py-3" name="allergens" defaultValue={initialProfile?.allergens.join(", ") ?? ""} placeholder="peanut, dairy" />
      </label>
      <label className="text-sm font-semibold">Budget <span className="font-normal text-[#88867e]">(₹, optional)</span>
        <input className="mt-2 w-full rounded-xl border border-[#e5ddcf] px-4 py-3" name="budget" type="number" min="0" defaultValue={initialProfile?.budget ?? ""} />
      </label>
      <div className="flex items-end sm:col-span-2">
        <button className="w-full rounded-full bg-[#e85d2a] px-5 py-3 font-bold text-white disabled:opacity-60 sm:w-auto" disabled={pending}>
          {pending ? "Saving…" : "Save preferences"}
        </button>
      </div>
      {error && <p className="text-sm text-red-700 sm:col-span-2" role="alert">{error}</p>}
      {saved && <p className="text-sm font-semibold text-green-700 sm:col-span-2" role="status">Preferences saved.</p>}
      <p className="text-xs leading-5 text-[#88867e] sm:col-span-2">If coordinates are not supplied, your delivery location is represented by the centre of your selected city.</p>
    </form>
  );
}
