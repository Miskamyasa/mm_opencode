#!/usr/bin/env bun

const dir = new URL("..", import.meta.url).pathname
process.chdir(dir)

import { $ } from "bun"
import path from "path"

import { createClient } from "@hey-api/openapi-ts"

await $`bun dev generate > ${dir}/openapi.json`.cwd(path.resolve(dir, "../../opencode"))
await Bun.write(path.resolve(dir, "../openapi.json"), await Bun.file("./openapi.json").text())

for (const version of ["v1", "v2"] as const) {
  await createClient({
    input: "./openapi.json",
    output: {
      path: version === "v1" ? "./src/gen" : "./src/v2/gen",
      tsConfigPath: path.join(dir, "tsconfig.json"),
      clean: true,
    },
    plugins: [
      { name: "@hey-api/typescript", exportFromIndex: false },
      {
        name: "@hey-api/sdk",
        instance: "OpencodeClient",
        exportFromIndex: false,
        auth: false,
        paramsStructure: version === "v1" ? "grouped" : "flat",
      },
      { name: "@hey-api/client-fetch", exportFromIndex: false, baseUrl: "http://opencode.internal" },
    ],
  })
}

await $`bun prettier --write src/gen`
await $`bun prettier --write src/v2`
await $`rm -rf dist`
await $`bun tsc`
await $`rm openapi.json`
