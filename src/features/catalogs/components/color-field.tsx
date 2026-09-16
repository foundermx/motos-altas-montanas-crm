"use client";

import { Input } from "@/components/ui/input";

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  allowEmpty?: boolean;
};

/** Native color picker + editable hex text (keeps the form value as a hex string). */
export function ColorField({ id, value, onChange, invalid, allowEmpty }: Props) {
  const picker = /^#[0-9a-fA-F]{6}$/.test(value) ? value : "#64748b";
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label="Selector de color"
        value={picker}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 w-10 cursor-pointer rounded-md border bg-transparent p-0.5"
      />
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={allowEmpty ? "Sin color" : "#22c55e"}
        className="font-mono uppercase"
        maxLength={7}
        aria-invalid={invalid}
      />
    </div>
  );
}
