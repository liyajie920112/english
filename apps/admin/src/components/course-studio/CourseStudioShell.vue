<script setup lang="ts">
defineProps<{
  eyebrow: string;
  title: string;
  description: string;
  sidebarless?: boolean;
}>();
</script>

<template>
  <section class="studio-shell" :class="{ 'studio-shell--sidebarless': sidebarless }">
    <aside v-if="!sidebarless" class="studio-shell__sidebar">
      <div class="studio-shell__sidebar-top">
        <p class="studio-shell__eyebrow">{{ eyebrow }}</p>
        <h2 class="studio-shell__title">{{ title }}</h2>
        <p class="studio-shell__description">{{ description }}</p>
      </div>
      <div v-if="$slots['sidebar-actions']" class="studio-shell__sidebar-actions">
        <slot name="sidebar-actions" />
      </div>
      <div class="studio-shell__sidebar-content">
        <slot name="sidebar" />
      </div>
    </aside>

    <div class="studio-shell__main">
      <header v-if="$slots.toolbar" class="studio-shell__toolbar">
        <slot name="toolbar" />
      </header>
      <div class="studio-shell__stage">
        <slot />
      </div>
    </div>
  </section>
</template>

<style scoped>
.studio-shell {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 14px;
  min-height: 100%;
}

.studio-shell--sidebarless {
  grid-template-columns: minmax(0, 1fr);
}

.studio-shell__sidebar,
.studio-shell__main {
  min-height: 0;
}

.studio-shell__sidebar {
  display: flex;
  flex-direction: column;
  padding: 18px 16px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid #e5e7eb;
  overflow: hidden;
}

.studio-shell__sidebar-top {
  padding-bottom: 20px;
}

.studio-shell__eyebrow {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--primary-strong);
}

.studio-shell__title {
  margin: 10px 0 0;
  font-size: 24px;
  line-height: 1.15;
  letter-spacing: -0.03em;
}

.studio-shell__description {
  margin: 10px 0 0;
  color: #6b7280;
  font-size: 13px;
  line-height: 1.7;
}

.studio-shell__sidebar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding-bottom: 18px;
}

.studio-shell__sidebar-content {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  padding-right: 4px;
}

.studio-shell__main {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  gap: 10px;
}

.studio-shell__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border-radius: 12px;
  background: #fff;
  border: 1px solid #e5e7eb;
}

.studio-shell__stage {
  min-height: 0;
  flex: 1;
  padding: 16px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid #e5e7eb;
  overflow: auto;
}

@media (max-width: 1280px) {
  .studio-shell {
    grid-template-columns: 1fr;
  }

  .studio-shell__sidebar {
    min-height: auto;
  }

  .studio-shell__sidebar-content {
    max-height: 260px;
  }
}
</style>
