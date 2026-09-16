"use client";

/** Last-resort boundary (root layout failures). Must render its own <html>/<body>. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="es">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 32, textAlign: "center" }}>
        <h1 style={{ fontSize: 20, fontWeight: 600 }}>Algo salió mal</h1>
        <p style={{ color: "#666", marginTop: 8 }}>
          Ocurrió un error inesperado.{error.digest ? ` (ref: ${error.digest})` : ""}
        </p>
        <button
          onClick={() => reset()}
          style={{
            marginTop: 16,
            padding: "8px 16px",
            borderRadius: 8,
            border: "1px solid #ccc",
            cursor: "pointer",
          }}
        >
          Reintentar
        </button>
      </body>
    </html>
  );
}
