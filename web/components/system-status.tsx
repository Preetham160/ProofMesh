import { CircleCheck, CircleX } from "lucide-react";
import { connection } from "next/server";

import { buttonVariants } from "@/components/ui/button";
import { API_URL, getHealth } from "@/lib/health";

function Row({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  const Icon = ok ? CircleCheck : CircleX;
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-3">
      <span className="flex items-center gap-3">
        <Icon
          aria-hidden
          className={ok ? "size-4 text-emerald-400" : "size-4 text-red-400"}
        />
        {label}
      </span>
      <span className="font-mono text-sm text-muted-foreground">{detail}</span>
    </li>
  );
}

export async function SystemStatus() {
  await connection();
  const health = await getHealth();

  if (!health) {
    return (
      <div role="alert" className="space-y-3 px-5 py-4">
        <p className="flex items-center gap-3">
          <CircleX aria-hidden className="size-4 text-red-400" />
          The API is not reachable.
        </p>
        <p className="text-sm text-muted-foreground">
          Tried <code className="font-mono">{API_URL}/health</code>. Start it with{" "}
          <code className="font-mono">make dev</code>.
        </p>
        {/* A full reload on purpose, so the health check runs again. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Check again
        </a>
      </div>
    );
  }

  const { database } = health;
  return (
    <ul className="divide-y divide-border">
      <Row label="API" ok detail={`v${health.version}`} />
      <Row
        label="Database"
        ok={database.reachable}
        detail={database.reachable ? "connected" : "unreachable"}
      />
      <Row
        label="Schema"
        ok={health.status === "ok"}
        detail={
          database.schema_revision
            ? `revision ${database.schema_revision}`
            : "not migrated"
        }
      />
      <Row
        label="Full-text search"
        ok={database.search_index}
        detail={database.search_index ? "FTS5 ready" : "missing"}
      />
    </ul>
  );
}
