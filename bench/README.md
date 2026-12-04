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
