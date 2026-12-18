/**
 * Returns the trimmed URL when it uses an explicit http:// or https:// scheme,
 * or null for empty/unsafe schemes such as javascript: or data:.
 */
export function safeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) {
    return null
  }
  const trimmed = rawUrl.trim()
  if (!/^https?:\/\//i.test(trimmed)) {
    return null
  }
  return trimmed
}
