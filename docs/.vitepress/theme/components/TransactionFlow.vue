<script setup lang="ts">
type FlowBox = {
  title: string;
  value: string;
  note?: string;
  /** `brand` highlights a box, `muted` de-emphasizes it. */
  tone?: "brand" | "muted";
};

withDefaults(
  defineProps<{
    inputs: FlowBox[];
    outputs: FlowBox[];
    label?: string;
    caption?: string;
  }>(),
  { label: "Transaction" }
);
</script>

<template>
  <figure class="tx-flow">
    <div class="grid">
      <section class="column inputs">
        <div class="heading">Consumed</div>
        <div v-for="box in inputs" :key="box.title" class="box" :class="box.tone">
          <span class="title">{{ box.title }}</span>
          <span class="value">{{ box.value }}</span>
          <span v-if="box.note" class="note">{{ box.note }}</span>
        </div>
      </section>

      <div class="hub" aria-hidden="true">
        <span>{{ label }}</span>
      </div>

      <section class="column outputs">
        <div class="heading">Created</div>
        <div v-for="box in outputs" :key="box.title" class="box" :class="box.tone">
          <span class="title">{{ box.title }}</span>
          <span class="value">{{ box.value }}</span>
          <span v-if="box.note" class="note">{{ box.note }}</span>
        </div>
      </section>
    </div>
    <figcaption v-if="caption">{{ caption }}</figcaption>
  </figure>
</template>

<style scoped>
.tx-flow {
  --link: 28px;
  margin: 24px 0;
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: stretch;
}

.column {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
}

.inputs {
  padding-right: var(--link);
}

.outputs {
  padding-left: var(--link);
}

.heading {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--vp-c-text-3);
}

.box {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg-soft);
}

.box.brand {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
}

.box.muted {
  border-style: dashed;
  background: transparent;
}

.title {
  font-size: 13px;
  color: var(--vp-c-text-2);
}

.value {
  font-family: var(--vp-font-family-mono);
  font-size: 16px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.note {
  font-size: 12px;
  color: var(--vp-c-text-3);
}

/* Connectors from each input to the hub, and from the hub to each output. */
.inputs .box::after,
.outputs .box::before {
  content: "";
  position: absolute;
  top: 50%;
  width: var(--link);
  border-top: 2px solid var(--vp-c-divider);
}

.inputs .box::after {
  left: 100%;
}

.outputs .box::before {
  right: 100%;
}

.outputs .box::after {
  content: "";
  position: absolute;
  top: calc(50% - 5px);
  left: -1px;
  border: 5px solid transparent;
  border-left-color: var(--vp-c-text-3);
  transform: translateX(-100%);
}

.hub {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 28px;
  padding: 12px 10px;
  border-radius: 8px;
  background: var(--vp-button-brand-bg);
  color: var(--vp-button-brand-text);
  font-size: 13px;
  font-weight: 600;
}

.hub span {
  writing-mode: vertical-rl;
  transform: rotate(180deg);
}

figcaption {
  margin-top: 12px;
  font-size: 14px;
  text-align: center;
  color: var(--vp-c-text-2);
}

@media (max-width: 640px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .inputs,
  .outputs {
    padding: 0;
  }

  .inputs .box::after,
  .outputs .box::before,
  .outputs .box::after {
    display: none;
  }

  .hub {
    margin: 0;
  }

  .hub span {
    writing-mode: horizontal-tb;
    transform: none;
  }

  .hub span::before,
  .hub span::after {
    content: " ↓ ";
  }
}
</style>
