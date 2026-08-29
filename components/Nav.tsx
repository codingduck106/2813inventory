"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/", label: "Inventory" },
  { href: "/add", label: "Add Item" },
  { href: "/logs", label: "Logs" },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="font-mono text-sm font-semibold tracking-tight text-ink">
            INV<span className="text-action">/</span>SYS
          </span>
          <span className="hidden text-xs text-subtle sm:inline">parts & tools tracker</span>
        </Link>
        <nav className="flex gap-1">
          {links.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-sm px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-action text-white"
                    : "text-ink hover:bg-base"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
