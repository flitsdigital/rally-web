"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Map, Users, User } from "lucide-react";
import Avatar from "@/components/Avatar";
import { useMe } from "@/lib/me";
import type { Me } from "@/lib/me";

const NAV = [
  { href: "/", label: "Planner", icon: Map },
  { href: "/crews", label: "Crews", icon: Users },
  { href: "/profiel", label: "Profiel", icon: User },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

// Desktop-shell: vaste linker-sidebar (md+) naast een scrollende content-kolom.
// Onder md valt de sidebar weg en komt er een compacte top-nav voor terug.
export default function AppShell({ children, wide }: { children: ReactNode; wide?: boolean }) {
  const path = usePathname();
  const { me } = useMe();

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col border-r border-white/[0.08] px-3 py-5 md:flex">
        <div className="px-2.5 pb-7 text-[22px] font-extrabold tracking-tight text-white">
          Rally<span className="text-lime">.</span>
        </div>
        <nav className="flex flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = isActive(path, href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-[15px] font-semibold transition-colors ${
                  on ? "bg-card text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white"
                }`}
              >
                <Icon className="h-[19px] w-[19px]" style={on ? { color: "var(--lime)" } : undefined} strokeWidth={2.2} />
                {label}
              </Link>
            );
          })}
        </nav>
        <Link href="/profiel" className="mt-auto flex items-center gap-2.5 rounded-[12px] px-2 py-2 transition-colors hover:bg-white/[0.04]">
          <Avatar url={me?.avatar_url} color={me?.color} name={me?.display_name} size={34} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-semibold text-white">{me?.display_name || "Gast"}</span>
            <span className="block text-[12px] text-white/40">{me?.isAnon ? "Gast-modus" : "Account"}</span>
          </span>
        </Link>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav path={path} me={me} />
        <main className={`mx-auto w-full flex-1 px-5 py-7 md:py-9 ${wide ? "max-w-5xl" : "max-w-2xl"}`}>{children}</main>
      </div>
    </div>
  );
}

function MobileNav({ path, me }: { path: string; me: Me | null }) {
  return (
    <nav
      className="sticky top-0 z-30 flex items-center gap-1 border-b border-white/[0.08] px-4 py-2.5 backdrop-blur md:hidden"
      style={{ background: "rgba(0,0,0,0.7)" }}
    >
      <span className="mr-2 text-[17px] font-extrabold tracking-tight">
        Rally<span className="text-lime">.</span>
      </span>
      {NAV.map(({ href, label }) => {
        const on = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            className={`rounded-[10px] px-3 py-1.5 text-[14px] font-semibold transition-colors ${on ? "bg-card text-lime" : "text-white/55"}`}
          >
            {label}
          </Link>
        );
      })}
      <Link href="/profiel" className="ml-auto" aria-label="Profiel">
        <Avatar url={me?.avatar_url} color={me?.color} name={me?.display_name} size={30} />
      </Link>
    </nav>
  );
}
