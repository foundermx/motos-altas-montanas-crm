"use client";

import { format } from "date-fns";
import { es } from "date-fns/locale";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = Omit<React.ComponentProps<"input">, "type" | "value"> & {
  type?: "date" | "datetime-local";
  value: string | undefined;
};

function label(value: string | undefined, withTime: boolean): string | null {
  if (!value) return null;
  const d = new Date(withTime ? value : `${value}T12:00`);
  if (Number.isNaN(d.getTime())) return null;
  return format(d, withTime ? "d MMM yyyy, HH:mm" : "d MMM yyyy", { locale: es });
}

/**
 * Native date input that always reads "17 dic 2026". The browser writes the native text in its own
 * language (mm/dd/yyyy on an English one), so that text is hidden and ours is laid over it; the
 * picker, the keyboard and the form value stay native.
 */
export function DateInput({ type = "date", value, className, onClick, ...props }: Props) {
  const text = label(value, type === "datetime-local");
  return (
    <span className={cn("relative block w-full min-w-0", className)}>
      <Input
        {...props}
        type={type}
        value={value ?? ""}
        onClick={(e) => {
          onClick?.(e);
          // Opens from anywhere on the field; not every browser has it, the icon always works.
          try {
            e.currentTarget.showPicker();
          } catch {}
        }}
        className="text-transparent [&::-webkit-date-and-time-value]:opacity-0 [&::-webkit-datetime-edit]:opacity-0"
      />
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-y-0 left-0 flex items-center truncate pl-4",
          !text && "text-muted-foreground",
        )}
      >
        {text ?? "Elegir fecha"}
      </span>
    </span>
  );
}
