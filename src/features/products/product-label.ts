/** "Marca Nombre · Modelo" for selects and read views (brand omitted when the name already has it). */
export function productLabel(p: {
  name: string;
  brand?: string | null;
  model?: string | null;
}): string {
  const withBrand =
    p.brand && !p.name.toLowerCase().startsWith(p.brand.toLowerCase())
      ? `${p.brand} ${p.name}`
      : p.name;
  return p.model ? `${withBrand} · ${p.model}` : withBrand;
}
