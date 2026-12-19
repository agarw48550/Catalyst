export function BuildSha({ className }: { className?: string }) {
  const sha = (process.env.NEXT_PUBLIC_BUILD_SHA || '').trim()
  if (!sha) return null
  const short = sha.slice(0, 7)
  return (
    <span className={className || 'hm-build-sha'} title={sha}>
      build {short}
    </span>
  )
}
