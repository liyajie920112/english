<script setup lang="ts">
defineProps<{
  title: string;
  categoryId?: number | null;
}>();

const backgroundStyle = {
  background:
    'linear-gradient(160deg, #fff6ec 0%, #ffe6d3 46%, #ffd8bf 100%)',
};

const glowStyle = {
  background:
    'radial-gradient(70% 60% at 50% 38%, rgba(255,255,255,0.62) 0%, rgba(255,255,255,0.16) 45%, rgba(255,255,255,0) 100%)',
};

const lineStyle = {
  backgroundImage:
    'repeating-linear-gradient(135deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 1px, transparent 11px)',
};
</script>

<template>
  <div class="relative h-full w-full overflow-hidden rounded-lg">
    <div class="absolute inset-0" :style="backgroundStyle"></div>
    <div class="absolute inset-0" :style="glowStyle"></div>
    <div class="absolute inset-0 opacity-45" :style="lineStyle"></div>
  </div>
</template>
