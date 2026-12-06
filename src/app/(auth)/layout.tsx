export default function AuthLayout({ children }: LayoutProps<"/">) {
  return <main className="bg-background min-h-svh">{children}</main>;
}
