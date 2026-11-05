export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-svh items-center justify-center bg-(image:--shell) px-4 py-10">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
