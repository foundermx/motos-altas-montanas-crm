"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type SelectOption = { value: string; label: string; color?: string | null };

/** Radix Select forbids `""` item values; this sentinel represents "no selection". */
const NONE = "__none__";

type Props = {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  /** When set, an extra first option that maps to `""` (e.g. "Todos" / "Sin especificar"). */
  emptyLabel?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  invalid?: boolean;
  size?: "sm" | "default";
  className?: string;
};

/**
 * Options-driven Select where `""` means "nothing selected" (form-friendly).
 * Optional `color` per option renders a dot (pipeline stages, catalogs).
 */
export function OptionSelect({
  value,
  onChange,
  options,
  placeholder = "Selecciona…",
  emptyLabel,
  disabled,
  id,
  ariaLabel,
  invalid,
  size = "default",
  className,
}: Props) {
  return (
    <Select
      value={value === "" ? (emptyLabel ? NONE : "") : value}
      onValueChange={(v) => onChange(v === NONE ? "" : v)}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        size={size}
        aria-label={ariaLabel}
        aria-invalid={invalid}
        className={className ?? "w-full"}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        {emptyLabel ? (
          <SelectItem value={NONE}>
            <span className="text-muted-foreground">{emptyLabel}</span>
          </SelectItem>
        ) : null}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.color ? (
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: o.color }}
                aria-hidden
              />
            ) : null}
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
