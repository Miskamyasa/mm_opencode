# Local build containers

- `base`: Ubuntu 24.04 with common build tools.
- `bun-node`: the base image with Bun and Node.js.

Build locally:

```sh
bun packages/containers/script/build.ts
```

`REGISTRY` and `TAG` control local image names. This script does not publish images.
