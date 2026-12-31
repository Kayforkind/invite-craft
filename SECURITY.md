# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **InviteCraft**, please do **not** open a public issue.
Report it privately via GitHub Security Advisories at `https://github.com/Kayforkind/invite-craft/security/advisories/new`.

## Built-In Security Guarantees
- **Zero EXIF / GPS leakage:** Uploaded photos are decoded onto an offscreen browser canvas and re-encoded as compressed `image/webp` (`<= 960px`) before leaving the device.
- **Zero IDOR on hosted invites & RSVPs:** Host management keys are generated with 192-bit CSPRNG entropy and stored only as `SHA-256` hashes in Cloudflare D1, verified in constant time via `X-Manage-Token`.
- **XSS-safe SSR & Single-File HTML Export:** Every dynamic string is HTML-escaped and embedded JSON escapes `<`, `>`, `&`, and line separators to prevent `</script>` breakout.
- **Strict URL & Upload Validation:** Only `http(s)` links and verified `RIFF....WEBP` binary uploads (`<= 350 KB`) are accepted; `javascript:` and SVG data URIs are blocked.
