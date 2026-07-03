"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, Camera, MoreHorizontal, Crown, UserMinus } from "lucide-react";
import AppShell from "@/components/AppShell";
import Avatar from "@/components/Avatar";
import ColorPicker from "@/components/ColorPicker";
import ShareDialog from "@/components/ShareDialog";
import { InsetSection, Row, SectionHeader } from "@/components/ui/list";
import { Menu, MenuItem, ConfirmDialog } from "@/components/ui/overlay";
import PillButton from "@/components/ui/PillButton";
import { supabase } from "@/lib/supabase";
import { useMe } from "@/lib/me";
import type { Group, Membership } from "@/lib/types";

type Confirm = { title: string; body?: string; confirmLabel?: string; danger?: boolean; action: () => Promise<void> };

export default function BeherenPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { me } = useMe();

  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Membership[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [share, setShare] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const [{ data: g }, { data: m }] = await Promise.all([
      supabase.from("groups").select("*").eq("id", id).maybeSingle(),
      supabase.from("memberships").select("*").eq("group_id", id).order("role"),
    ]);
    if (!g) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    const grp = g as Group;
    setGroup(grp);
    setName(grp.name);
    setDescription(grp.description ?? "");
    setColor(grp.color);
    setMembers((m ?? []) as Membership[]);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const isOwner = !!me && !!group && group.owner_id === me.uid;
  const dirty =
    !!group &&
    (name.trim() !== group.name ||
      description.trim() !== (group.description ?? "") ||
      (color ?? "") !== (group.color ?? ""));

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1800);
  };

  async function save() {
    if (!group || !name.trim()) return;
    setSaving(true);
    const patch = { name: name.trim(), description: description.trim() || null, color };
    const { error } = await supabase.from("groups").update(patch).eq("id", group.id);
    setSaving(false);
    if (error) return alert("Opslaan mislukt: " + error.message);
    setGroup({ ...group, ...patch });
    flash("Opgeslagen ✓");
  }

  async function uploadPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !group) return;
    setUploading(true);
    const path = `${group.owner_id}/groups/${group.id}.jpg`;
    const up = await supabase.storage.from("media").upload(path, file, { upsert: true, contentType: file.type });
    if (up.error) {
      setUploading(false);
      return alert("Upload mislukt: " + up.error.message);
    }
    const { data } = supabase.storage.from("media").getPublicUrl(path);
    const url = `${data.publicUrl}?t=${Date.now()}`;
    await supabase.from("groups").update({ avatar_url: url }).eq("id", group.id);
    setGroup({ ...group, avatar_url: url });
    setUploading(false);
  }

  const askMakeOwner = (m: Membership) =>
    setConfirm({
      title: `${m.display_name || "Dit lid"} eigenaar maken?`,
      body: "Jij wordt daarna gewoon lid van de crew.",
      confirmLabel: "Maak eigenaar",
      action: async () => {
        const { error } = await supabase.rpc("transfer_ownership", { p_group: id, p_user: m.user_id });
        if (error) return alert(error.message);
        await load();
        flash("Eigenaar overgedragen");
      },
    });

  const askKick = (m: Membership) =>
    setConfirm({
      title: `${m.display_name || "Dit lid"} verwijderen?`,
      body: "Dit lid wordt uit de crew gehaald.",
      confirmLabel: "Verwijderen",
      danger: true,
      action: async () => {
        const { error } = await supabase.rpc("remove_member", { p_group: id, p_user: m.user_id });
        if (error) return alert(error.message);
        await load();
      },
    });

  const askNewCode = () =>
    setConfirm({
      title: "Nieuwe join-code?",
      body: "De oude code werkt daarna niet meer.",
      confirmLabel: "Nieuwe code",
      action: async () => {
        const { error } = await supabase.rpc("refresh_join_code", { p_group: id });
        if (error) return alert(error.message);
        await load();
        flash("Nieuwe code ✓");
      },
    });

  const askLeave = () =>
    setConfirm({
      title: "Crew verlaten?",
      body: "Dit kan niet ongedaan worden gemaakt.",
      confirmLabel: "Verlaten",
      danger: true,
      action: async () => {
        if (!me) return;
        const { error } = await supabase.from("memberships").delete().eq("group_id", id).eq("user_id", me.uid);
        if (error) return alert(error.message);
        router.push("/crews");
      },
    });

  const askDestroy = () =>
    setConfirm({
      title: `Crew "${group?.name}" verwijderen?`,
      body: "Alle routes en leden gaan mee. Dit kan niet ongedaan worden gemaakt.",
      confirmLabel: "Verwijderen",
      danger: true,
      action: async () => {
        const { error } = await supabase.from("groups").delete().eq("id", id);
        if (error) return alert(error.message);
        router.push("/crews");
      },
    });

  if (notFound) {
    return (
      <AppShell>
        <div className="py-20 text-center">
          <p className="text-[19px] font-bold text-white">Crew niet gevonden</p>
          <Link href="/crews" className="mt-5 inline-block rounded-full bg-lime px-5 py-2.5 text-[15px] font-semibold text-black">
            Terug naar crews
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Link href={`/crews/${id}`} className="inline-flex items-center gap-1 text-[15px] font-semibold text-white/55 transition-colors hover:text-white">
        <ChevronLeft className="h-[18px] w-[18px]" /> Terug
      </Link>
      <h1 className="mt-3 text-[34px] font-extrabold leading-none tracking-tight text-white">Beheren</h1>

      {loading || !group ? (
        <div className="mt-6 space-y-4">
          <div className="skeleton h-52" />
          <div className="skeleton h-28" />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {isOwner && (
            <section className="rounded-card bg-card p-5">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <Avatar url={group.avatar_url} color={color} name={name} size={64} />
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full bg-lime text-black disabled:opacity-60"
                    style={{ border: "2px solid var(--card)" }}
                    title="Groepsfoto wijzigen"
                  >
                    <Camera className="h-3.5 w-3.5" strokeWidth={2.2} />
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={uploadPhoto} />
                </div>
                <div className="flex-1">
                  <label className="text-[13px] font-semibold text-white/40">Crewnaam</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={40}
                    className="focus-ring mt-1 w-full rounded-field bg-card-hi px-4 py-3 text-[17px] text-white outline-none"
                  />
                  <div className="mt-1 text-right text-[11px] text-white/30">{name.length}/40</div>
                </div>
              </div>

              <label className="mt-3 block text-[13px] font-semibold text-white/40">Omschrijving</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder="Waar staat deze crew voor?"
                className="focus-ring mt-1 w-full resize-none rounded-field bg-card-hi px-4 py-3 text-[15px] text-white placeholder:text-white/30 outline-none"
              />

              <label className="mt-4 block text-[13px] font-semibold text-white/40">Themakleur</label>
              <div className="mt-2.5">
                <ColorPicker value={color} onChange={setColor} />
              </div>

              <PillButton className="mt-5" onClick={save} disabled={!dirty || saving || !name.trim()}>
                {saving ? "Opslaan…" : "Opslaan"}
              </PillButton>
            </section>
          )}

          {/* Uitnodigen */}
          <div>
            <SectionHeader>Uitnodigen</SectionHeader>
            <section className="rounded-card bg-card p-5">
              <p className="text-[13.5px] text-white/55">Leden joinen met deze code in de app.</p>
              <div className="mt-3 flex items-center gap-2.5">
                <span className="flex-1 rounded-field bg-card-hi px-4 py-3 text-center font-mono text-[19px] font-bold tracking-widest text-lime">
                  {group.join_code}
                </span>
                <button onClick={() => setShare(true)} className="h-[50px] rounded-field bg-lime px-5 text-[16px] font-semibold text-black transition-transform active:scale-95">
                  Deel
                </button>
              </div>
              {isOwner && (
                <button onClick={askNewCode} className="mt-2.5 text-[13px] font-semibold text-white/40 transition-colors hover:text-white/70">
                  Nieuwe code aanmaken
                </button>
              )}
            </section>
          </div>

          {/* Leden */}
          <div>
            <SectionHeader>Leden · {members.length}</SectionHeader>
            <InsetSection inset={68}>
              {members.map((m) => {
                const canManage = isOwner && m.role !== "owner";
                return (
                  <Row
                    key={m.user_id}
                    leading={<Avatar color={m.color} name={m.display_name} size={44} />}
                    title={
                      <>
                        {m.display_name || "Rijder"}
                        {m.user_id === me?.uid && <span className="text-white/40"> · jij</span>}
                      </>
                    }
                    subtitle={m.role === "owner" ? "Eigenaar" : undefined}
                    trailing={
                      canManage ? (
                        <div className="relative">
                          <button
                            onClick={() => setMenuFor((f) => (f === m.user_id ? null : m.user_id))}
                            className="grid h-9 w-9 place-items-center rounded-full text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white"
                            aria-label="Acties"
                          >
                            <MoreHorizontal className="h-5 w-5" />
                          </button>
                          <Menu open={menuFor === m.user_id} onClose={() => setMenuFor(null)}>
                            <MenuItem onClick={() => { setMenuFor(null); askMakeOwner(m); }}>
                              <Crown className="h-[18px] w-[18px]" /> Maak eigenaar
                            </MenuItem>
                            <MenuItem danger onClick={() => { setMenuFor(null); askKick(m); }}>
                              <UserMinus className="h-[18px] w-[18px]" /> Verwijderen
                            </MenuItem>
                          </Menu>
                        </div>
                      ) : undefined
                    }
                  />
                );
              })}
            </InsetSection>
            {isOwner && <p className="mt-2 px-1.5 text-[12px] text-white/30">Tik het menu bij een lid om eigenaar te maken of te verwijderen.</p>}
          </div>

          {/* Gevarenzone */}
          <div>
            <SectionHeader>Gevarenzone</SectionHeader>
            <section className="rounded-card bg-card p-5">
              {isOwner ? (
                <>
                  <button onClick={askDestroy} className="w-full rounded-field py-3 text-[16px] font-semibold text-finish transition-colors hover:bg-white/[0.03]" style={{ background: "color-mix(in srgb, var(--finish) 10%, transparent)" }}>
                    Crew verwijderen
                  </button>
                  <p className="mt-2.5 text-[12px] text-white/40">
                    Kan niet ongedaan worden gemaakt. Wil je alleen zelf weg? Draag eerst het eigenaarschap over aan een lid.
                  </p>
                </>
              ) : (
                <>
                  <button onClick={askLeave} className="w-full rounded-field py-3 text-[16px] font-semibold text-finish transition-colors hover:bg-white/[0.03]" style={{ background: "color-mix(in srgb, var(--finish) 10%, transparent)" }}>
                    Crew verlaten
                  </button>
                  <p className="mt-2.5 text-[12px] text-white/40">Kan niet ongedaan worden gemaakt.</p>
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {group && <ShareDialog open={share} group={group} onClose={() => setShare(false)} />}
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm?.title ?? ""}
        body={confirm?.body}
        confirmLabel={confirm?.confirmLabel}
        danger={confirm?.danger}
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
