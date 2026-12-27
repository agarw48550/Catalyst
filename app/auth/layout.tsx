export default function AuthLayout({ children }: { children: React.ReactNode }) {
  // Signed-in visitors are redirected by proxy.ts so this shell can be cached.
  return children
}
