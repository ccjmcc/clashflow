# Release checklist

## Source and build

- [ ] Version matches `package.json`, `wxt.config.ts`, changelog, and listing.
- [ ] `npm ci` completes without a vulnerability warning.
- [ ] `npm run assets` completes.
- [ ] `npm run check` passes.
- [ ] Production manifest contains no unexpected permissions.
- [ ] Store ZIP contains the built extension at its root.
- [ ] SHA-256 checksum is recorded.

## Manual Chrome verification

- [ ] Clean install opens the disclosure screen.
- [ ] Disclosure can be accepted.
- [ ] Fixed proxy, smart proxy, PAC, Direct, and System modes work.
- [ ] Optional all-site access appears only when credentials are configured.
- [ ] Import accepts lines, supported Clash YAML, and ClashFlow backups.
- [ ] Default export redacts credentials.
- [ ] English and Chinese interfaces work.
- [ ] Light/dark themes and keyboard shortcut work.
- [ ] Another proxy-controlling extension produces a conflict warning.
- [ ] System proxy is restored before uninstall testing.

## Store dashboard

- [ ] Listing text and screenshots are uploaded.
- [ ] Icon and promotional images have the exact required dimensions.
- [ ] Privacy policy URL is publicly reachable.
- [ ] Website and support URLs are publicly reachable.
- [ ] Privacy-practices answers match the submitted binary.
- [ ] Permission and single-purpose justifications are pasted.
- [ ] No remote-code use is declared.
- [ ] Reviewer instructions are included.
- [ ] Distribution is set to Public and the intended countries are selected.
- [ ] Developer email is verified in the Chrome Web Store dashboard.
- [ ] Final preview contains no truncated text or missing images.
