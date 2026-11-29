#!/usr/bin/env bun

import { $ } from "bun"

process.chdir(new URL("../../..", import.meta.url).pathname)
const pkg = await Bun.file("package.json").json()
const version = pkg.packageManager?.split("@")[1]
if (!version) throw new Error("packageManager must specify a Bun version")

const registry = process.env.REGISTRY ?? "ghcr.io/anomalyco"
const tag = process.env.TAG ?? "24.04"
await $`docker build -f packages/containers/base/Dockerfile -t ${registry}/build/base:${tag} .`
await $`docker build -f packages/containers/bun-node/Dockerfile -t ${registry}/build/bun-node:${tag} --build-arg REGISTRY=${registry} --build-arg BUN_VERSION=${version} .`
