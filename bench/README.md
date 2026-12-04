# Benchmarks

Times config parsing, file matching, and `paths` matching on the built package.

```sh
pnpm bench
```

To check for a regression, build another checkout and pass its entry point. Both builds run the same workloads, side by side:

```sh
pnpm bench ../other-checkout/dist/index.mjs
```

Run it twice on an idle machine before treating a difference as real. Small differences between identical builds are normal.

Compare builds after any change to how paths are resolved or matched. The returned functions run once per import or file, so work that can happen while the matcher is created should not happen on each call.
