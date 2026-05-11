<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { ref, watch } from 'vue';

interface PuzzleToken {
  id: number;
  text: string;
}

const props = defineProps<{
  availableTokens: PuzzleToken[];
  selectedTokens: PuzzleToken[];
  selectedTokenIds: number[];
  enabled: boolean;
  hasError: boolean;
  errorNonce: number;
}>();

const emit = defineEmits<{
  choose: [tokenId: number];
  unchoose: [tokenId: number];
  clear: [];
}>();

const shakeActive = ref(false);
watch(
  () => props.errorNonce,
  () => {
    if (!props.hasError) return;
    shakeActive.value = false;
    requestAnimationFrame(() => {
      shakeActive.value = true;
      window.setTimeout(() => {
        shakeActive.value = false;
      }, 360);
    });
  },
);
</script>

<template>
  <div class="puzzle-wrap">
    <div class="puzzle-selected" :class="[selectedTokens.length ? 'is-filled' : '', hasError ? 'is-error' : '', shakeActive ? 'is-shaking' : '']">
      <button
        v-if="selectedTokens.length"
        type="button"
        class="puzzle-clear-btn"
        :disabled="!enabled"
        aria-label="清空已选词块"
        @click="emit('clear')"
      >
        <Icon icon="solar:close-circle-linear" class="text-[15px]" />
      </button>
      <TransitionGroup name="puzzle-chip-fx" tag="div" class="puzzle-chip-lane puzzle-chip-lane--selected">
        <button
          v-for="token in selectedTokens"
          :key="`picked-${token.id}`"
          type="button"
          class="puzzle-chip puzzle-chip--selected"
          :disabled="!enabled"
          @click="emit('unchoose', token.id)"
        >
          {{ token.text }}
        </button>
      </TransitionGroup>
      <span v-if="!selectedTokens.length" class="puzzle-placeholder">点击下方单词按钮进行组句</span>
    </div>

    <div class="puzzle-pool">
      <TransitionGroup name="puzzle-chip-fx" tag="div" class="puzzle-chip-lane puzzle-chip-lane--pool">
        <button
          v-for="token in availableTokens"
          :key="`pool-${token.id}`"
          type="button"
          class="puzzle-chip puzzle-chip--pool"
          :disabled="!enabled || selectedTokenIds.includes(token.id)"
          @click="emit('choose', token.id)"
        >
          {{ token.text }}
        </button>
      </TransitionGroup>
      <span v-if="!availableTokens.length" class="puzzle-placeholder puzzle-placeholder--pool">词块已全部选完，正在判题…</span>
    </div>
  </div>
</template>

<style scoped>
.puzzle-wrap {
  width: min(640px, 100%);
  display: grid;
  gap: 7px;
}

.puzzle-selected {
  position: relative;
  min-height: 96px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 36%, transparent);
  border-radius: 12px;
  padding: 10px 44px 10px 14px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 6px;
  background: color-mix(in srgb, var(--color-primary) 9%, var(--color-base-100));
}

.puzzle-selected.is-filled {
  border-style: solid;
}

.puzzle-selected.is-error {
  border-color: color-mix(in srgb, var(--color-error) 78%, transparent);
  background: color-mix(in srgb, var(--color-error) 7%, var(--color-base-100));
}

.puzzle-selected.is-shaking {
  animation: puzzle-shake 0.34s ease-in-out;
}

.puzzle-clear-btn {
  position: absolute;
  top: 9px;
  right: 9px;
  height: 24px;
  width: 24px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--color-base-content) 16%, transparent);
  color: color-mix(in srgb, var(--color-base-content) 65%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 95%, transparent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.14s ease;
}

.puzzle-clear-btn:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--color-error) 28%, transparent);
  color: color-mix(in srgb, var(--color-error) 88%, transparent);
  background: color-mix(in srgb, var(--color-error) 8%, var(--color-base-100));
}

.puzzle-clear-btn:disabled {
  opacity: 0.45;
}

.puzzle-placeholder {
  font-size: 12px;
  font-weight: 650;
  color: color-mix(in srgb, var(--color-base-content) 46%, transparent);
  text-align: center;
}

.puzzle-chip-lane {
  width: 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.puzzle-chip-lane--selected {
  min-height: 28px;
}

.puzzle-pool {
  min-height: 66px;
  border-radius: 12px;
  padding: 8px 9px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 6px;
  background: transparent;
}

.puzzle-placeholder--pool {
  color: color-mix(in srgb, var(--color-primary) 56%, var(--color-base-content));
}

.puzzle-chip {
  border: 1px solid color-mix(in srgb, var(--color-base-content) 26%, transparent);
  border-radius: 8px;
  padding: 5px 11px;
  font-size: 16px;
  font-weight: 650;
  line-height: 1.2;
  background: transparent;
  color: color-mix(in srgb, var(--color-base-content) 86%, transparent);
  box-shadow: none;
  transition:
    transform 0.14s ease,
    background 0.14s ease,
    box-shadow 0.14s ease,
    border-color 0.14s ease,
    color 0.14s ease;
  cursor: pointer;
  user-select: none;
}

.puzzle-chip:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.puzzle-chip--pool {
  border-style: solid;
  background: transparent;
  color: color-mix(in srgb, var(--color-base-content) 78%, transparent);
}

.puzzle-chip--pool:disabled {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--color-primary) 24%, transparent);
  color: color-mix(in srgb, var(--color-primary) 50%, var(--color-base-content));
  background: transparent;
  box-shadow: none;
}

.puzzle-chip--pool:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--color-primary) 38%, transparent);
  color: color-mix(in srgb, var(--color-primary) 88%, var(--color-base-content));
  background: color-mix(in srgb, var(--color-primary) 7%, transparent);
  box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 10%, transparent);
}

.puzzle-chip--selected {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: color-mix(in srgb, var(--color-primary) 92%, var(--color-base-content));
  border-color: color-mix(in srgb, var(--color-primary) 46%, transparent);
  font-size: 17px;
}

.puzzle-chip--selected:hover:not(:disabled) {
  transform: translateY(-1px);
  background: color-mix(in srgb, var(--color-primary) 16%, transparent);
  box-shadow: 0 2px 8px color-mix(in srgb, var(--color-primary) 12%, transparent);
}

.puzzle-chip-fx-enter-active,
.puzzle-chip-fx-leave-active {
  transition: all 0.18s ease;
}

.puzzle-chip-fx-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.96);
}

.puzzle-chip-fx-leave-to {
  opacity: 0;
  transform: translateY(-8px) scale(0.96);
}

.puzzle-chip-fx-move {
  transition: transform 0.2s ease;
}

@keyframes puzzle-shake {
  0%,
  100% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-6px);
  }
  40% {
    transform: translateX(5px);
  }
  60% {
    transform: translateX(-4px);
  }
  80% {
    transform: translateX(3px);
  }
}
</style>
