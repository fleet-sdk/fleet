# Notice for the Previous Documentation Site

Copy the block below to the top of every page on the old site (`fleet-sdk.github.io/docs`, source: [fleet-sdk/docs](https://github.com/fleet-sdk/docs)). In VitePress, the simplest way is a `banner` in the theme layout, or a `::: warning` block at the top of each Markdown page. This file is excluded from the new site's build.

---

::: warning The Fleet SDK documentation has moved
These pages are no longer updated. The current documentation, covering every Fleet SDK package, lives at **[fleet-sdk.github.io/fleet](https://fleet-sdk.github.io/fleet/)**.

Pages from this site are available at the same paths:

- [Getting Started](https://fleet-sdk.github.io/fleet/getting-started)
- [Building Transactions](https://fleet-sdk.github.io/fleet/transaction-building)
- [Wallet Interaction](https://fleet-sdk.github.io/fleet/wallet-interaction)
- [Burning Tokens](https://fleet-sdk.github.io/fleet/token-burning)
:::

---

## Optional: Redirect Instead

To send readers straight to the new site, replace each old page with a redirect. In the old repository's `docs/.vitepress/config.ts`:

```ts
// Adds a meta refresh to every page, pointing at the same path on the new site.
transformHead({ pageData }) {
  const path = pageData.relativePath.replace(/(index)?\.md$/, "");
  return [["meta", { "http-equiv": "refresh", content: `0; url=https://fleet-sdk.github.io/fleet/${path}` }]];
}
```

Also add a note to the old repository's README and archive the repository once the redirect is live.
