# Runa ᚠ

Private, offline-first personal finance app for iOS. Expo SDK 58, TypeScript strict, pnpm.

```bash
pnpm install
pnpm ios          # build the dev client and run it on the simulator
pnpm start        # Metro only (dev client already installed)
pnpm prebuild     # regenerate ios/ after changing app.config.ts or native deps

pnpm typecheck && pnpm lint && pnpm test   # before calling work done
pnpm format
```

- Native settings: `app.config.ts` + config plugins. `ios/` is generated; never edit or commit it.
- Add packages with `pnpm expo install <pkg>`; new dependencies need an ADR.
