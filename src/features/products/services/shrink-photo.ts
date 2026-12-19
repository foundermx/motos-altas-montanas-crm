/** Longest side after shrinking: sharp on the detail page, about 100 KB as JPEG. */
const MAX_SIDE = 1000;

/** Browser only: reduces a photo of any size to a small JPEG data URL before it is uploaded. */
export async function shrinkPhoto(file: File): Promise<string> {
  // `from-image` applies the rotation phones store in the file.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext("2d");
  if (!g) throw new Error("no canvas");
  // JPEG has no transparency: a cut-out PNG gets a white background instead of black.
  g.fillStyle = "#fff";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8);
}
