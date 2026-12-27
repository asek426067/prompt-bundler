# prompt-bundler

Bundle prompt templates and their partials into one resolved file. A line that
holds only `@include(name)` is replaced with `partials/name.md`, recursively, and
`${key}` placeholders are filled from `--set` values.

```sh
node --experimental-strip-types src/cli.ts main.md --partials partials --set tone=calm
```

`--check` resolves everything without printing and `--strict` fails when a
placeholder has no value. `--out bundle.md` writes the result to a file and
`--max-depth 8` lowers the include nesting limit. Tests run with
`node --experimental-strip-types --test tests/`.

Source: https://github.com/asek426067/prompt-bundler
