import { domain } from "./stage"

new sst.cloudflare.x.Astro("Web", {
  domain: "docs." + domain,
  path: "packages/web",
  environment: {
    SST_STAGE: $app.stage,
  },
})
