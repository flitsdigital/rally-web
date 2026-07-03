"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Car as CarIcon } from "lucide-react";
import AppShell from "@/components/AppShell";
import Avatar from "@/components/Avatar";
import ColorPicker from "@/components/ColorPicker";
import AuthGate from "@/components/AuthGate";
import { InsetSection, Row } from "@/components/ui/list";
import { StatusPill } from "@/components/ui/controls";
import { ConfirmDialog } from "@/components/ui/overlay";
import { Button } from "@/components/ui/Button";
import { supabase } from "@/lib/supabase";
import { useMe } from "@/lib/me";
import type { Car } from "@/lib/types";

export default function ProfielPage() {
  const router = useRouter();
  const { me, loading: meLoading, refresh } = useMe();

  const [name, setName] = useState("");
  const [color, setColor] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [cars, setCars] = useState<Car[]>([]);
  const [carsLoading, setCarsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [gate, setGate] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (me && !hydrated) {
      setName(me.display_name ?? "");
      setColor(me.color);
      setAvatarUrl(me.avatar_url);
      setHydrated(true);
    }
  }, [me, hydrated]);

  const loadCars = useCallback(async (uid: string) => {
    const { data } = await supabase.from("cars").select().eq("user_id", uid).order("created_at");
    setCars((data ?? []) as Car[]);
    setCarsLoading(false);
  }, []);

  useEffect(() => {
    if (me?.uid) loadCars(me.uid);
  }, [me?.uid, loadCars]);

  const dirty = !!me && (name.trim() !== (me.display_name ?? "") || (color ?? "") !== (me.color ?? ""));
  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 1800);
  };

  async function save() {
    if (!me) return;
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ data: { display_name: name.trim() || null, color, avatar_url: avatarUrl } });
    if (!error) await supabase.from("memberships").update({ display_name: name.trim() || null, color }).eq("user_id", me.uid);
    setSaving(false);
    if (error) return alert("Opslaan mislukt: " + error.message);
    await refresh();
    flash("Opgeslagen ✓");
  }

  async function uploadAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !me) return;
    setUploading(true);
    const path = `${me.uid}/avatar.jpg`;
    const up = await supabase.storage.from("media").upload(path, file, { upsert: true, contentType: file.type });
    if (up.error) {
      setUploading(false);
      return alert("Upload mislukt: " + up.error.message);
    }
    const { data } = supabase.storage.from("media").getPublicUrl(path);
    const url = `${data.publicUrl}?t=${Date.now()}`;
    await supabase.auth.updateUser({ data: { avatar_url: url } });
    setAvatarUrl(url);
    setUploading(false);
    await refresh();
  }

  async function addCar() {
    if (!me) return;
    if (me.isAnon) return setGate(true);
    const { data, error } = await supabase.from("cars").insert({ user_id: me.uid }).select().single();
    if (error || !data) return alert("Aanmaken mislukt: " + error?.message);
    router.push(`/profiel/auto/${(data as Car).id}`);
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  return (
    <AppShell>
      <h1 className="text-[34px] font-extrabold leading-none tracking-tight text-white">Profiel</h1>

      {meLoading || !me ? (
        <div className="mt-6 space-y-4">
          <div className="skeleton h-56" />
          <div className="skeleton h-20" />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {/* Identiteit */}
          <section className="rounded-card bg-card p-5">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar url={avatarUrl} color={color} name={name} size={72} />
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full bg-lime text-black disabled:opacity-60"
                  style={{ border: "2px solid var(--card)" }}
                  title="Foto wijzigen"
                >
                  <Camera className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
                <input ref={fileRef} type="file" accept="image/*" hidden onChange={uploadAvatar} />
              </div>
              <div className="min-w-0 flex-1">
                <label className="text-[13px] font-semibold text-white/40">Weergavenaam</label>
                <div className="relative mt-1">
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={40}
                    placeholder="Jouw naam"
                    className="focus-ring w-full rounded-field bg-card-hi py-3 pl-4 pr-14 text-[17px] text-white placeholder:text-white/30 outline-none"
                  />
                  <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] tabular-nums text-white/30">
                    {name.length}/40
                  </span>
                </div>
              </div>
            </div>

            <label className="mt-4 block text-[13px] font-semibold text-white/40">Themakleur</label>
            <p className="mt-0.5 text-[12px] text-white/40">Zo zie je jezelf terug in je crews.</p>
            <div className="mt-2.5">
              <ColorPicker value={color} onChange={setColor} />
            </div>

            <div className="mt-5">
              <Button onClick={save} disabled={!dirty || saving}>
                {saving ? "Opslaan…" : "Opslaan"}
              </Button>
            </div>
          </section>

          {/* Account — anon→account is een conversiemoment, dus lime-getint. */}
          <section
            className="flex flex-wrap items-center justify-between gap-3 rounded-card p-4"
            style={
              me.isAnon
                ? { background: "color-mix(in srgb, var(--lime) 8%, var(--card))", border: "0.5px solid color-mix(in srgb, var(--lime) 28%, transparent)" }
                : { background: "var(--card)" }
            }
          >
            {me.isAnon ? (
              <>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-white">Je bent gast</div>
                  <div className="text-[12.5px] text-white/55">Maak een account om auto's toe te voegen en je data te bewaren.</div>
                </div>
                <Button onClick={() => setGate(true)}>Account maken</Button>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-white">Account</div>
                  <div className="truncate text-[12.5px] text-white/50">{me.email}</div>
                </div>
                <StatusPill tone="lime">Actief</StatusPill>
              </>
            )}
          </section>

          {/* Mijn auto's */}
          <div>
            <div className="mb-2 flex items-center justify-between px-1.5">
              <span className="text-[13px] font-semibold uppercase tracking-[0.6px] text-white/30">Mijn auto's</span>
              {cars.length > 0 && (
                <button onClick={addCar} className="focus-ring rounded-md text-[13px] font-semibold text-lime transition-colors hover:text-lime-core">
                  + Auto toevoegen
                </button>
              )}
            </div>

            {carsLoading ? (
              <div className="skeleton h-20" />
            ) : cars.length === 0 ? (
              <div className="rounded-card bg-card px-6 py-10 text-center">
                <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-[18px] bg-card-hi">
                  <CarIcon className="h-6 w-6 text-lime" strokeWidth={1.8} />
                </div>
                <h4 className="text-[16px] font-bold text-white">Nog geen auto&apos;s</h4>
                <p className="mx-auto mt-1 max-w-xs text-[13px] text-white/55">Voeg je auto toe zodat je crew ziet waarmee je rijdt.</p>
                <div className="mt-4 flex justify-center">
                  <Button onClick={addCar}>Voeg je eerste auto toe</Button>
                </div>
              </div>
            ) : (
              <InsetSection inset={70}>
                {cars.map((c) => (
                  <Row
                    key={c.id}
                    leading={<CarThumb car={c} />}
                    title={[c.make, c.model].filter(Boolean).join(" ") || "Naamloze auto"}
                    subtitle={[c.hp ? `${c.hp} pk` : null, c.plate].filter(Boolean).join(" · ")}
                    chevron
                    onClick={() => router.push(`/profiel/auto/${c.id}`)}
                  />
                ))}
              </InsetSection>
            )}
          </div>

          {/* Uitloggen — stil, weg van de primaire acties. */}
          <div className="flex justify-center pt-1">
            <Button variant="danger" onClick={() => (me.isAnon ? setConfirmOut(true) : signOut())}>
              Uitloggen
            </Button>
          </div>
        </div>
      )}

      <AuthGate
        open={gate}
        title="Account nodig voor auto's"
        blurb="Auto's toevoegen vereist een account. Je houdt je huidige crews en gegevens."
        onClose={() => setGate(false)}
        onDone={async () => {
          setGate(false);
          await refresh();
        }}
      />
      <ConfirmDialog
        open={confirmOut}
        onClose={() => setConfirmOut(false)}
        title="Uitloggen?"
        body="Je gebruikt een gast-identiteit. Na uitloggen kun je vanuit deze browser niet meer bij deze crews en auto's."
        confirmLabel="Uitloggen"
        danger
        onConfirm={signOut}
      />
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </AppShell>
  );
}

function CarThumb({ car }: { car: Car }) {
  const thumb = car.photos?.[0] ?? null;
  return (
    <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[12px] bg-card-hi">
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumb} alt="" className="h-full w-full object-cover" />
      ) : (
        <CarIcon className="h-5 w-5 text-white/40" />
      )}
    </div>
  );
}
