import solid from "vite-plugin-solid"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [
    solid({
      // OpenTUI's runtime transform uses universal output from @opentui/solid;
      // the built bundle must use the same JSX runtime the host injects.
      solid: { generate: "universal", moduleName: "@opentui/solid" },
    }),
  ],
  build: {
    target: "es2022",
    minify: false,
    sourcemap: true,
    lib: {
      entry: "src/tui.tsx",
      formats: ["es"],
      fileName: "tui",
    },
    rollupOptions: {
      // Provided by the OpenCode TUI runtime, never bundled.
      external: [
        /^node:/,
        "@opencode/plugin/tui",
        "@opentui/core",
        "@opentui/solid",
        "solid-js",
        "solid-js/store",
      ],
    },
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
})
