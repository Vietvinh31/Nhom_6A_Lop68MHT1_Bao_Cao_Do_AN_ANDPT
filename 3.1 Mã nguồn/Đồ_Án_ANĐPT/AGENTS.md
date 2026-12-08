# ComNgon development

- Preserve `docs/ORIGINAL_README.md` and requirements. Default language: Vietnamese.
- User and admin portals are separate Next.js applications sharing NestJS/Prisma.
- Default deny: recheck account, entitlement, session, episode and KID at playback, media and license boundaries.
- Never expose raw DRM keys in UI, source, logs, URLs or manifests. Encrypt keys at rest with an environment master key.
- No fake metrics or pretend encryption. Label seeded catalog/demo material clearly.
- Activation redemption and approval must be transactional; test concurrent redemption.
- Invoke FFmpeg/Packager with argument arrays and shell disabled.
- Run typecheck, build and applicable integration/browser security tests; record actual outcomes and unverified deployment dependencies.
- ClearKey and visible watermark are educational protections, not commercial DRM or forensic proof.
