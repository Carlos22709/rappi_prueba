"use client";

import type { LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SectionProps {
  title: string;
  description?: ReactNode;
  icon: LucideIcon;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Tarjeta de sección con título, icono y entrada suave. */
export function Section({ title, description, icon: Icon, action, className, children }: SectionProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={cn("min-w-0", className)}
    >
      <Card className="h-full gap-3 shadow-[0_1px_2px_rgba(32,32,50,.04),0_8px_24px_-12px_rgba(32,32,50,.10)] ring-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-[0.95rem] font-semibold">
            <span className="grid size-7 place-items-center rounded-lg bg-brand-soft text-brand">
              <Icon className="size-4" aria-hidden />
            </span>
            {title}
          </CardTitle>
          {description && <CardDescription className="text-xs">{description}</CardDescription>}
          {action && <CardAction>{action}</CardAction>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </motion.div>
  );
}
