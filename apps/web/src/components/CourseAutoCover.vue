<script setup lang="ts">
defineProps<{
  title: string;
  categoryKey?: string | null;
}>();

const backgroundStyle = {
  background:
    'linear-gradient(160deg, #ffffff 0%, #f2f9ff 46%, #d9ebfb 100%)',
};

const glowStyle = {
  background:
    'radial-gradient(70% 60% at 50% 38%, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.16) 45%, rgba(255,255,255,0) 100%)',
};

const lineStyle = {
  backgroundImage:
    'repeating-linear-gradient(135deg, rgba(9,127,232,0.1) 0px, rgba(9,127,232,0.1) 1px, transparent 1px, transparent 11px)',
};
</script>

<template>
  <div class="relative h-full w-full overflow-hidden rounded-lg">
    <div class="absolute inset-0" :style="backgroundStyle"></div>
    <div class="absolute inset-0" :style="glowStyle"></div>
    <div class="absolute inset-0 opacity-45" :style="lineStyle"></div>
  </div>
</template>
