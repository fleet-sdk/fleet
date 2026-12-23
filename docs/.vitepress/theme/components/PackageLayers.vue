<script setup lang="ts">
import { withBase } from "vitepress";

type Package = { name: string; link: string };
type Layer = { packages: Package[]; note?: string; highlight?: boolean };

// Top to bottom: each layer depends only on the layers below it.
const layers: Layer[] = [
  {
    packages: [{ name: "mock-chain", link: "/api/mock-chain" }],
    note: "also uses wallet"
  },
  {
    packages: [
      { name: "wallet", link: "/api/wallet" },
      { name: "compiler", link: "/api/compiler" },
      { name: "blockchain-providers", link: "/api/blockchain-providers" },
      { name: "babel-fees-plugin", link: "/api/babel-fees-plugin" },
      { name: "ageusd-plugin", link: "/api/ageusd-plugin" }
    ]
  },
  { packages: [{ name: "core", link: "/api/core/transaction-builder" }], highlight: true },
  { packages: [{ name: "serializer", link: "/api/serializer" }] },
  { packages: [{ name: "crypto", link: "/api/crypto" }] },
  { packages: [{ name: "common", link: "/api/common" }] }
];
</script>

<template>
  <figure class="package-layers">
    <ol class="layers">
      <li
        v-for="(layer, index) in layers"
        :key="index"
        class="layer"
        :class="{ highlight: layer.highlight }"
      >
        <a v-for="pkg in layer.packages" :key="pkg.name" class="pkg" :href="withBase(pkg.link)">
          <span class="scope">@fleet-sdk/</span>{{ pkg.name }}
        </a>
        <span v-if="layer.note" class="note">{{ layer.note }}</span>
      </li>
    </ol>
    <figcaption>Each package builds on the packages below it.</figcaption>
  </figure>
</template>

<style scoped>
.package-layers {
  margin: 24px 0;
}

.layers {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.layer {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 0;
  padding: 12px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
}

/* An arrow from each layer down to the one it builds on. */
.layer + .layer {
  margin-top: 22px;
}

.layer + .layer::before {
  content: "";
  position: absolute;
  bottom: calc(100% + 1px);
  left: 50%;
  height: 21px;
  border-left: 2px solid var(--vp-c-divider);
}

.layer:not(:last-child)::after {
  content: "";
  position: absolute;
  top: calc(100% + 16px);
  left: calc(50% - 4px);
  border: 5px solid transparent;
  border-top-color: var(--vp-c-text-3);
}

.layer.highlight {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.pkg {
  padding: 4px 10px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
  background: var(--vp-c-bg);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  font-weight: 600;
  color: var(--vp-c-text-1);
  text-decoration: none;
  transition:
    border-color 0.2s,
    color 0.2s;
}

.pkg:hover {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}

.scope {
  font-weight: 400;
  color: var(--vp-c-text-3);
}

.note {
  font-size: 12px;
  color: var(--vp-c-text-3);
}

figcaption {
  margin-top: 12px;
  font-size: 14px;
  text-align: center;
  color: var(--vp-c-text-2);
}
</style>
