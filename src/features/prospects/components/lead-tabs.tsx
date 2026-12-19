"use client";

import { useState, type ReactNode } from "react";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

/**
 * On phones the lead splits in Actividad (first: what happened and what is next) and Datos. On
 * larger screens both are on the page, data first. Both are always rendered, only hidden.
 */
export function LeadTabs({ activity, data }: { activity: ReactNode; data: ReactNode }) {
  const [tab, setTab] = useState("activity");
  return (
    <>
      <Tabs value={tab} onValueChange={setTab} className="md:hidden">
        <TabsList className="w-full">
          <TabsTrigger value="activity" className="flex-1">
            Actividad
          </TabsTrigger>
          <TabsTrigger value="data" className="flex-1">
            Datos
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className={cn("flex flex-col gap-4", tab !== "data" && "max-md:hidden")}>{data}</div>
      <div className={cn("flex flex-col gap-4", tab !== "activity" && "max-md:hidden")}>
        {activity}
      </div>
    </>
  );
}
