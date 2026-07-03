"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, KeyRound } from "lucide-react";
import AppShell from "@/components/AppShell";
import Avatar from "@/components/Avatar";
import AuthGate from "@/components/AuthGate";
import { InsetSection, Row } from "@/components/ui/list";
import { Input, StatusPill } from "@/components/ui/controls";
import { Modal } from "@/components/ui/overlay";
import PillButton from "@/components/ui/PillButton";
import { Button } from "@/components/ui/Button";
import { supabase } from "@/lib/supabase";
import { useMe } from "@/lib/me";
import type { Group } from "@/lib/types";

interface Crew extends Group {
  role: "owner" | "member";
  memberCount: number;
}

export default function CrewsPage() {
  const router = useRouter();
  const { me, refresh } = useMe();
  const [crews, setCrews] = useState<Crew[]>([]);
  const [live, setLive] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [gate, setGate] = useState(false);
  const [dialog, setDialog] = useState<null | "create" | "join">(null);

  const load = useCallback(async (uid: string) => {
    const { data } = await supabase.from("memberships").select("role, groups(*)").eq("user_id", uid);
    const rows = (data ?? []) as unknown as { role: "owner" | "member"; groups: Group | null }[];
    const base: Crew[] = rows
      .filter((r) => r.groups)
      .map((r) => ({ ...(r.groups as Group), role: r.role, memberCount: 1 }));
    const ids = base.map((g) => g.id);
    if (ids.length) {
      const { data: mem } = await supabase.from("memberships").select("group_id").in("group_id", ids);
      const counts: Record<string, number> = {};
      for (const m of (mem ?? []) as { group_id: string }[]) counts[m.group_id] = (counts[m.group_id] ?? 0) + 1;
      for (const g of base) g.memberCount = counts[g.id] ?? 1;
    }
    base.sort((a, b) => a.name.localeCompare(b.name));
    setCrews(base);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (me?.uid) load(me.uid);
  }, [me?.uid, load]);

  const idsKey = crews.map((c) => c.id).join(",");
  useEffect(() => {
    const ids = idsKey ? idsKey.split(",") : [];
    if (!ids.length) return;
    let alive = true;
    async function poll() {
      const cutoff = new Date(Date.now() - 60_000).toISOString();
      const { data } = await supabase.from("live_positions").select("group_id, user_id").in("group_id", ids).gt("updated_at", cutoff);
      if (!alive) return;
      const seen: Record<string, Set<string>> = {};
      for (const p of (data ?? []) as { group_id: string; user_id: string }[]) (seen[p.group_id] ??= new Set()).add(p.user_id);
      const counts: Record<string, number> = {};
      for (const id of ids) counts[id] = seen[id]?.size ?? 0;
      setLive(counts);
    }
    poll();
    const t = setInterval(poll, 25_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [idsKey]);

  function startCreate() {
    if (!me) return;
    if (me.isAnon) return setGate(true);
    setDialog("create");
  }

  return (
    <AppShell wide>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[34px] font-extrabold leading-none tracking-tight text-white">Crews</h1>
          <p className="mt-2 text-[15px] text-white/55">Je groepen. Start een rit, bekijk routes en beheer leden.</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="tonal" onClick={() => setDialog("join")}>
            <KeyRound className="h-4 w-4" /> Join
          </Button>
          <Button onClick={startCreate}>
            <Plus className="h-4 w-4" strokeWidth={2.6} /> Nieuwe crew
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="skeleton h-40" />
      ) : crews.length === 0 ? (
        <EmptyCrews onCreate={startCreate} onJoin={() => setDialog("join")} />
      ) : (
        <InsetSection inset={68}>
          {crews.map((c) => (
            <Row
              key={c.id}
              leading={<Avatar url={c.avatar_url} color={c.color} name={c.name} size={44} />}
              title={c.name}
              subtitle={`${c.memberCount} ${c.memberCount === 1 ? "lid" : "leden"}${c.role === "owner" ? " · eigenaar" : ""}`}
              trailing={live[c.id] > 0 ? <StatusPill tone="lime" dot>{live[c.id]} rijden nu</StatusPill> : undefined}
              chevron
              onClick={() => router.push(`/crews/${c.id}`)}
            />
          ))}
        </InsetSection>
      )}

      <AuthGate
        open={gate}
        title="Account nodig om een crew te starten"
        blurb="Joinen kan als gast, maar een eigen crew starten vereist een account. Je houdt je huidige crews en auto's."
        onClose={() => setGate(false)}
        onDone={async () => {
          setGate(false);
          await refresh();
          setDialog("create");
        }}
      />

      <PromptModal
        open={dialog === "create"}
        onClose={() => setDialog(null)}
        title="Nieuwe crew"
        blurb="Geef je crew een naam. Je krijgt een join-code om leden uit te nodigen."
        placeholder="Crewnaam…"
        cta="Aanmaken"
        maxLength={40}
        onSubmit={async (name) => {
          const { data, error } = await supabase.rpc("create_group", { p_name: name, p_display_name: me?.display_name || "Rijder" });
          if (error) return error.message;
          if (me?.uid) await load(me.uid);
          const g = Array.isArray(data) ? data[0] : data;
          if (g?.id) router.push(`/crews/${g.id}`);
          return null;
        }}
      />

      <PromptModal
        open={dialog === "join"}
        onClose={() => setDialog(null)}
        title="Join een crew"
        blurb="Voer de join-code in die je van de crew kreeg."
        placeholder="Join-code…"
        cta="Meedoen"
        uppercase
        onSubmit={async (code) => {
          const { error } = await supabase.rpc("join_group_by_code", { p_code: code.toUpperCase(), p_display_name: me?.display_name || "Rijder" });
          if (error) return error.message;
          if (me?.uid) await load(me.uid);
          return null;
        }}
      />
    </AppShell>
  );
}

function EmptyCrews({ onCreate, onJoin }: { onCreate: () => void; onJoin: () => void }) {
  return (
    <div className="rounded-card bg-card px-6 py-14 text-center">
      <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-[20px] bg-card-hi text-3xl">🏍️</div>
      <h3 className="text-[19px] font-bold text-white">Nog geen crews</h3>
      <p className="mx-auto mt-1 max-w-sm text-[14px] text-white/55">Start je eigen crew of join er een met een code van je vrienden.</p>
      <div className="mx-auto mt-6 flex justify-center gap-2">
        <Button variant="tonal" onClick={onJoin}>Join met code</Button>
        <Button onClick={onCreate}>Start een crew</Button>
      </div>
    </div>
  );
}

function PromptModal({
  open,
  onClose,
  title,
  blurb,
  placeholder,
  cta,
  maxLength,
  uppercase,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  blurb: string;
  placeholder: string;
  cta: string;
  maxLength?: number;
  uppercase?: boolean;
  onSubmit: (value: string) => Promise<string | null>;
}) {
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => {
      setV("");
      setErr(null);
      setBusy(false);
    }, 250);
    return () => clearTimeout(t);
  }, [open]);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    if (!v.trim()) return;
    setBusy(true);
    setErr(null);
    const msg = await onSubmit(v.trim());
    setBusy(false);
    if (msg) setErr(msg);
    else onClose();
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="prompt-title">
      <h3 id="prompt-title" className="text-[20px] font-bold text-white">{title}</h3>
      <p className="mt-1 text-[13.5px] text-white/55">{blurb}</p>
      <form onSubmit={go} className="mt-4 space-y-3">
        <Input
          autoFocus
          value={v}
          onChange={(e) => setV(uppercase ? e.target.value.toUpperCase() : e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          className={uppercase ? "font-mono tracking-widest" : ""}
        />
        {err && <p className="text-[13px] text-finish">{err}</p>}
        <PillButton type="submit" disabled={busy}>{busy ? "Bezig…" : cta}</PillButton>
      </form>
    </Modal>
  );
}
