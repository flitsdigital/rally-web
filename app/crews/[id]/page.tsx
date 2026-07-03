"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, Settings, Play, Share2, Copy, Check } from "lucide-react";
import AppShell from "@/components/AppShell";
import Avatar from "@/components/Avatar";
import ShareDialog from "@/components/ShareDialog";
import { InsetSection, Row, SectionHeader, IconBadge } from "@/components/ui/list";
import { StatusPill } from "@/components/ui/controls";
import { Button } from "@/components/ui/Button";
import { supabase } from "@/lib/supabase";
import { useMe } from "@/lib/me";
import type { Group, Membership } from "@/lib/types";

export default function CrewHub() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { me } = useMe();

  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<Membership[]>([]);
  const [live, setLive] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [share, setShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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
    setGroup(g as Group);
    setMembers((m ?? []) as Membership[]);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    async function poll() {
      const cutoff = new Date(Date.now() - 60_000).toISOString();
      const { data } = await supabase.from("live_positions").select("user_id").eq("group_id", id).gt("updated_at", cutoff);
      if (!alive) return;
      setLive(new Set((data ?? []).map((p: { user_id: string }) => p.user_id)));
    }
    poll();
    const t = setInterval(poll, 25_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2000);
  };

  async function copyCode() {
    if (!group?.join_code) return;
    try {
      await navigator.clipboard.writeText(group.join_code);
      setCopied(true);
      flash("Code gekopieerd ✓");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setShare(true);
    }
  }

  function ride() {
    flash("Live rijden gaat via de app 📱");
  }

  if (notFound) {
    return (
      <AppShell>
        <div className="py-20 text-center">
          <p className="text-[19px] font-bold text-white">Crew niet gevonden</p>
          <p className="mt-1 text-[14px] text-white/55">Deze crew bestaat niet, of je bent geen lid.</p>
          <Link href="/crews" className="mt-5 inline-flex h-10 items-center rounded-full bg-lime px-[18px] text-[15px] font-semibold text-black">
            Terug naar crews
          </Link>
        </div>
      </AppShell>
    );
  }

  const liveCount = live.size;

  return (
    <AppShell>
      <Link href="/crews" className="inline-flex items-center gap-1 text-[15px] font-semibold text-white/55 transition-colors hover:text-white">
        <ChevronLeft className="h-[18px] w-[18px]" /> Crews
      </Link>

      {loading || !group ? (
        <div className="mt-4 space-y-4">
          <div className="skeleton h-28" />
          <div className="skeleton h-36" />
          <div className="skeleton h-16" />
        </div>
      ) : (
        <>
          <section className="mt-4 flex items-center gap-4 rounded-card bg-card p-5">
            <Avatar url={group.avatar_url} color={group.color} name={group.name} size={64} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[22px] font-bold tracking-tight text-white">{group.name}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13px] text-white/55">
                <span>
                  {members.length} {members.length === 1 ? "lid" : "leden"}
                </span>
                {liveCount > 0 && (
                  <StatusPill tone="lime" dot>
                    {liveCount} rijden nu
                  </StatusPill>
                )}
              </div>
            </div>
          </section>

          {/* Invite — de kern van de crew-hub: haal je rijders de app in. */}
          <section className="mt-4 rounded-card bg-card p-5">
            <SectionHeader className="px-0 pb-2.5">Nodig je crew uit</SectionHeader>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="font-mono text-[30px] font-bold leading-none tracking-[0.14em] text-lime">{group.join_code}</div>
                <p className="mt-2 text-[13px] text-white/50">Deel deze code — je crew voert 'm in de app in en rijdt mee.</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button onClick={copyCode}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Gekopieerd" : "Kopieer code"}
                </Button>
                <Button variant="tonal" onClick={() => setShare(true)}>
                  <Share2 className="h-4 w-4" /> QR / deel
                </Button>
              </div>
            </div>
          </section>

          {/* Beheer + rit — secundair. Rijden zelf gebeurt in de app. */}
          <div className="mt-4">
            <InsetSection>
              <Row
                leading={<IconBadge icon={<Settings className="h-5 w-5" />} />}
                title="Beheren"
                subtitle="Leden & instellingen"
                chevron
                onClick={() => router.push(`/crews/${id}/beheren`)}
              />
              <Row
                leading={<IconBadge icon={<Play className="h-4 w-4 fill-current" />} />}
                title="Start rit"
                subtitle="De rit rijd je live in de app"
                onClick={ride}
              />
            </InsetSection>
          </div>

          <div className="mt-7">
            <SectionHeader>Leden</SectionHeader>
            <InsetSection inset={68}>
              {members.map((m) => (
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
                    live.has(m.user_id) ? (
                      <StatusPill tone="lime" dot>
                        rijdt
                      </StatusPill>
                    ) : undefined
                  }
                />
              ))}
            </InsetSection>
          </div>
        </>
      )}

      {group && <ShareDialog open={share} group={group} onClose={() => setShare(false)} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </AppShell>
  );
}
