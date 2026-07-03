"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, X, Plus, ImagePlus } from "lucide-react";
import AppShell from "@/components/AppShell";
import { ConfirmDialog } from "@/components/ui/overlay";
import PillButton from "@/components/ui/PillButton";
import { supabase } from "@/lib/supabase";
import { useMe } from "@/lib/me";
import type { Car } from "@/lib/types";

type Confirm = { title: string; body?: string; confirmLabel?: string; action: () => Promise<void> };

export default function AutoPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { me } = useMe();

  const [car, setCar] = useState<Car | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [variant, setVariant] = useState("");
  const [hp, setHp] = useState("");
  const [plate, setPlate] = useState("");

  const [active, setActive] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("cars").select().eq("id", id).maybeSingle();
    if (!data) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    const c = data as Car;
    setCar(c);
    setMake(c.make ?? "");
    setModel(c.model ?? "");
    setVariant(c.variant ?? "");
    setHp(c.hp?.toString() ?? "");
    setPlate(c.plate ?? "");
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 1800);
  };

  const photos = car?.photos ?? [];
  const dirty =
    !!car &&
    (make.trim() !== (car.make ?? "") ||
      model.trim() !== (car.model ?? "") ||
      variant.trim() !== (car.variant ?? "") ||
      hp.trim() !== (car.hp?.toString() ?? "") ||
      plate.trim().toUpperCase() !== (car.plate ?? ""));

  async function save() {
    if (!car) return;
    setSaving(true);
    const patch = {
      make: make.trim() || null,
      model: model.trim() || null,
      variant: variant.trim() || null,
      hp: hp.trim() ? parseInt(hp, 10) || null : null,
      plate: plate.trim() ? plate.trim().toUpperCase() : null,
    };
    const { error } = await supabase.from("cars").update(patch).eq("id", car.id);
    setSaving(false);
    if (error) return alert("Opslaan mislukt: " + error.message);
    setCar({ ...car, ...patch });
    flash("Opgeslagen ✓");
  }

  async function addPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !car || !me) return;
    setUploading(true);
    const path = `${me.uid}/cars/${car.id}/${Date.now()}.jpg`;
    const up = await supabase.storage.from("media").upload(path, file, { upsert: true, contentType: file.type });
    if (up.error) {
      setUploading(false);
      return alert("Upload mislukt: " + up.error.message);
    }
    const url = supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
    const next = [...(car.photos ?? []), url];
    await supabase.from("cars").update({ photos: next }).eq("id", car.id);
    setCar({ ...car, photos: next });
    setActive(next.length - 1);
    setUploading(false);
  }

  const askRemovePhoto = (idx: number) =>
    setConfirm({
      title: "Foto verwijderen?",
      confirmLabel: "Verwijderen",
      action: async () => {
        if (!car) return;
        const next = (car.photos ?? []).filter((_, i) => i !== idx);
        await supabase.from("cars").update({ photos: next }).eq("id", car.id);
        setCar({ ...car, photos: next });
        setActive(0);
      },
    });

  const askDestroy = () =>
    setConfirm({
      title: "Auto verwijderen?",
      body: "Dit kan niet ongedaan worden gemaakt.",
      confirmLabel: "Verwijderen",
      action: async () => {
        if (!car) return;
        const { error } = await supabase.from("cars").delete().eq("id", car.id);
        if (error) return alert(error.message);
        router.push("/profiel");
      },
    });

  if (notFound) {
    return (
      <AppShell>
        <div className="py-20 text-center">
          <p className="text-[19px] font-bold text-white">Auto niet gevonden</p>
          <Link href="/profiel" className="mt-5 inline-block rounded-full bg-lime px-5 py-2.5 text-[15px] font-semibold text-black">
            Terug naar profiel
          </Link>
        </div>
      </AppShell>
    );
  }

  const heroPhoto = photos[active] ?? photos[0];

  return (
    <AppShell>
      <Link href="/profiel" className="inline-flex items-center gap-1 text-[15px] font-semibold text-white/55 transition-colors hover:text-white">
        <ChevronLeft className="h-[18px] w-[18px]" /> Profiel
      </Link>

      {loading || !car ? (
        <div className="mt-4 space-y-4">
          <div className="skeleton" style={{ aspectRatio: "16 / 10" }} />
          <div className="skeleton h-44" />
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {/* Foto-galerij hero */}
          <div>
            <div className="relative overflow-hidden rounded-card bg-card-hi" style={{ aspectRatio: "16 / 10" }}>
              {heroPhoto ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={heroPhoto} alt="" className="h-full w-full object-cover" />
                  <button
                    onClick={() => askRemovePhoto(active)}
                    className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full text-white"
                    style={{ background: "rgba(0,0,0,0.55)" }}
                    title="Foto verwijderen"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <button onClick={() => fileRef.current?.click()} className="grid h-full w-full place-items-center gap-1.5 text-white/40">
                  <ImagePlus className="h-8 w-8 text-lime" strokeWidth={1.8} />
                  <span className="text-[14px] font-semibold">Foto toevoegen</span>
                </button>
              )}
              {hp.trim() && (
                <div className="absolute bottom-3 left-3 rounded-[12px] bg-lime px-3 py-1.5 text-[15px] font-extrabold text-black">{hp} pk</div>
              )}
            </div>

            <div className="thin-scroll mt-2.5 flex gap-2 overflow-x-auto">
              {photos.map((p, i) => (
                <button
                  key={p}
                  onClick={() => setActive(i)}
                  className="h-14 w-20 shrink-0 overflow-hidden rounded-[12px]"
                  style={{ border: i === active ? "2px solid var(--lime)" : "0.5px solid var(--separator)" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
              <button
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="grid h-14 w-20 shrink-0 place-items-center rounded-[12px] bg-card text-lime disabled:opacity-60"
                style={{ border: "0.5px solid var(--separator)" }}
                title="Foto toevoegen"
              >
                {uploading ? "…" : <Plus className="h-5 w-5" />}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={addPhoto} />
            </div>
          </div>

          {/* Specs */}
          <section className="rounded-card bg-card p-5">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Merk" value={make} onChange={setMake} placeholder="BMW" />
              <Field label="Model" value={model} onChange={setModel} placeholder="M3" />
              <Field label="Type" value={variant} onChange={setVariant} placeholder="Competition" />
              <Field label="Vermogen (pk)" value={hp} onChange={(v) => setHp(v.replace(/[^0-9]/g, ""))} placeholder="510" inputMode="numeric" />
              <div className="col-span-2">
                <Field label="Kenteken" value={plate} onChange={(v) => setPlate(v.toUpperCase())} placeholder="XX-123-X" mono />
              </div>
            </div>

            <PillButton className="mt-5" onClick={save} disabled={!dirty || saving}>
              {saving ? "Opslaan…" : "Opslaan"}
            </PillButton>
          </section>

          <button
            onClick={askDestroy}
            className="w-full rounded-field py-3.5 text-[15px] font-semibold text-finish transition-colors hover:bg-white/[0.03]"
            style={{ background: "color-mix(in srgb, var(--finish) 10%, transparent)" }}
          >
            Auto verwijderen
          </button>
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.title ?? ""}
        body={confirm?.body}
        confirmLabel={confirm?.confirmLabel}
        danger
        onConfirm={async () => {
          await confirm?.action();
        }}
      />
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </AppShell>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  mono,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
  inputMode?: "numeric";
}) {
  return (
    <label className="block">
      <span className="text-[13px] font-semibold text-white/40">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        className={`focus-ring mt-1 w-full rounded-field bg-card-hi px-4 py-3 text-[16px] text-white placeholder:text-white/30 outline-none ${mono ? "font-mono uppercase tracking-widest" : ""}`}
      />
    </label>
  );
}
