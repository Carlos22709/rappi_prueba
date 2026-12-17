"use client";

import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { AlertTriangle, Check, Database, Filter, Loader2, Search, Siren, Sigma } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TOOL_LABELS: Record<string, { running: string; done: string; icon: typeof Search }> = {
  getSummary: { running: "Consultando resumen", done: "Resumen consultado", icon: Sigma },
  listIncidents: { running: "Buscando anomalías", done: "Anomalías consultadas", icon: Siren },
  getHourlyProfile: { running: "Analizando perfil horario", done: "Perfil horario consultado", icon: Search },
  getDataQuality: { running: "Revisando calidad de datos", done: "Calidad de datos consultada", icon: Database },
  updateDashboardFilters: { running: "Actualizando dashboard", done: "Dashboard actualizado", icon: Filter },
};

/** Markdown mínimo: **negritas**, listas con "-" o "*" y saltos de línea. */
function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((chunk, i) =>
    chunk.startsWith("**") && chunk.endsWith("**") ? <strong key={i} className="font-semibold">{chunk.slice(2, -2)}</strong> : chunk,
  );
}

function MarkdownLite({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (list.length) blocks.push(<ul key={blocks.length} className="my-1 list-disc space-y-0.5 pl-4">{list.map((li, i) => <li key={i}>{renderInline(li)}</li>)}</ul>);
    list = [];
  };
  for (const line of text.split("\n")) {
    const item = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (item) { list.push(item[1]); continue; }
    flush();
    if (line.trim()) blocks.push(<p key={blocks.length} className="my-1">{renderInline(line.replace(/^#+\s*/, ""))}</p>);
  }
  flush();
  return <>{blocks}</>;
}

export function ChatMessage({ message }: { message: UIMessage }) {
  const isUser = message.role === "user";
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={cn("flex flex-col gap-1.5", isUser ? "items-end" : "items-start")}
    >
      {message.parts.map((part, i) => {
        if (part.type === "text" && part.text.trim()) {
          return (
            <div
              key={i}
              className={cn(
                "max-w-[92%] rounded-2xl px-3 py-2 text-[0.83rem] leading-relaxed",
                isUser ? "rounded-br-md bg-brand text-white" : "rounded-bl-md bg-muted/70 text-foreground",
              )}
            >
              {isUser ? part.text : <MarkdownLite text={part.text} />}
            </div>
          );
        }
        if (isToolUIPart(part)) {
          const name = getToolName(part);
          const label = TOOL_LABELS[name] ?? { running: name, done: name, icon: Search };
          const failed = part.state === "output-error";
          const done = part.state === "output-available";
          const reason = name === "updateDashboardFilters" && done ? (part.output as { reason?: string })?.reason : undefined;
          return (
            <span
              key={i}
              className={cn(
                "inline-flex max-w-[92%] items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.72rem]",
                failed ? "border-danger/40 text-danger" : done ? "border-brand-accent/50 bg-brand-soft/60 text-secondary-foreground" : "text-muted-foreground",
              )}
              title={reason}
            >
              {failed ? <AlertTriangle className="size-3" /> : done ? <Check className="size-3" /> : <Loader2 className="size-3 animate-spin" />}
              <label.icon className="size-3 opacity-70" aria-hidden />
              <span className="truncate">{failed ? `Error: ${label.running.toLowerCase()}` : done ? label.done : `${label.running}…`}</span>
            </span>
          );
        }
        return null;
      })}
    </motion.div>
  );
}
