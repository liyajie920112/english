<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import type { CaptchaChallengeResponse } from '../../../api/types';

const props = defineProps<{
  visible: boolean;
  challenge: CaptchaChallengeResponse | null;
  account: string;
  pending?: boolean;
}>();

const emit = defineEmits<{
  close: [];
  refresh: [];
  verify: [payload: { offsetX: number; durationMs: number; trail: number[] }];
}>();

const trackRef = ref<HTMLDivElement | null>(null);
const knobActive = ref(false);
const knobX = ref(0);
const startClientX = ref(0);
const startAt = ref(0);
const trail = ref<number[]>([]);

const sliderMax = computed(() => Math.max(0, props.challenge?.sliderMax || 0));
const pieceY = computed(() => props.challenge?.pieceY || 0);
const pieceSize = computed(() => props.challenge?.pieceSize || 52);

function resetSlider() {
  knobActive.value = false;
  knobX.value = 0;
  startClientX.value = 0;
  startAt.value = 0;
  trail.value = [];
}

function onPointerDown(event: PointerEvent) {
  if (!props.challenge || props.pending) return;
  knobActive.value = true;
  startClientX.value = event.clientX;
  startAt.value = performance.now();
  trail.value = [0];
  (event.target as HTMLElement)?.setPointerCapture?.(event.pointerId);
}

function onPointerMove(event: PointerEvent) {
  if (!knobActive.value || !props.challenge) return;
  const delta = event.clientX - startClientX.value;
  const clamped = Math.max(0, Math.min(sliderMax.value, delta));
  knobX.value = clamped;
  if (trail.value.length < 160) {
    trail.value.push(clamped);
  }
}

function onPointerUp(event: PointerEvent) {
  if (!knobActive.value || !props.challenge) return;
  knobActive.value = false;
  (event.target as HTMLElement)?.releasePointerCapture?.(event.pointerId);
  emit('verify', {
    offsetX: knobX.value,
    durationMs: Math.max(0, Math.round(performance.now() - startAt.value)),
    trail: [...trail.value],
  });
}

watch(
  () => props.visible,
  (visible) => {
    if (visible) resetSlider();
  },
);

watch(
  () => props.challenge?.challengeId,
  () => {
    resetSlider();
  },
);

onBeforeUnmount(() => {
  resetSlider();
});
</script>

<template>
  <div
    v-if="visible"
    class="fixed inset-0 z-[130] flex items-center justify-center bg-[#06233d]/42 px-4 backdrop-blur-[2px]"
    @click.self="$emit('close')"
  >
    <div class="captcha-dialog">
      <div class="captcha-head">
        <div>
          <h3>请完成交互验证</h3>
          <p>验证通过后才会发送验证码到账号：{{ account }}</p>
        </div>
        <button type="button" class="captcha-close" @click="$emit('close')">
          <Icon icon="solar:close-circle-linear" />
        </button>
      </div>

      <div v-if="challenge" class="captcha-stage">
        <div class="captcha-canvas" :style="{ width: `${challenge.width}px`, height: `${challenge.height}px` }">
          <img :src="challenge.backgroundImage" alt="captcha" draggable="false" />
          <img
            class="captcha-piece"
            :src="challenge.pieceImage"
            alt="piece"
            draggable="false"
            :style="{ width: `${pieceSize}px`, height: `${pieceSize}px`, top: `${pieceY}px`, left: `${knobX}px` }"
          />
        </div>

        <div ref="trackRef" class="captcha-track">
          <div class="captcha-track-fill" :style="{ width: `${knobX + 42}px` }"></div>
          <button
            type="button"
            class="captcha-knob"
            :style="{ transform: `translateX(${knobX}px)` }"
            :disabled="pending"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="onPointerUp"
          >
            <Icon icon="solar:double-alt-arrow-right-linear" />
          </button>
          <span class="captcha-track-text">按住滑块，拖动完成拼图</span>
        </div>
      </div>

      <div class="captcha-actions">
        <button type="button" class="dialog-btn is-ghost" :disabled="pending" @click="$emit('refresh')">换一张</button>
        <button type="button" class="dialog-btn is-primary" :disabled="pending" @click="$emit('close')">取消</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.captcha-dialog {
  width: min(430px, calc(100vw - 24px));
  border-radius: 22px;
  border: 1px solid #d9e7f7;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 24px 56px rgba(3, 24, 48, 0.24);
  padding: 18px;
}

.captcha-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.captcha-head h3 {
  margin: 0;
  color: #082d54;
  font-size: 20px;
  font-weight: 900;
}

.captcha-head p {
  margin: 6px 0 0;
  color: #6b7f95;
  font-size: 13px;
  line-height: 1.45;
}

.captcha-close {
  border: 0;
  background: transparent;
  color: #87a1bd;
  font-size: 22px;
  cursor: pointer;
}

.captcha-stage {
  margin-top: 14px;
}

.captcha-canvas {
  position: relative;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid #d5e3f3;
  user-select: none;
}

.captcha-canvas > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.captcha-piece {
  position: absolute;
  z-index: 2;
  filter: drop-shadow(0 5px 8px rgba(8, 45, 84, 0.18));
  pointer-events: none;
}

.captcha-track {
  position: relative;
  margin-top: 12px;
  height: 46px;
  border-radius: 12px;
  border: 1px solid #d5e3f3;
  background: #f4f9ff;
  overflow: hidden;
}

.captcha-track-fill {
  position: absolute;
  inset: 0 auto 0 0;
  background: linear-gradient(90deg, rgba(0, 91, 171, 0.15), rgba(0, 91, 171, 0.06));
}

.captcha-track-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #7b91a8;
  font-size: 13px;
  pointer-events: none;
}

.captcha-knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 40px;
  height: 40px;
  border: 1px solid #c4d8ef;
  border-radius: 10px;
  background: #fff;
  color: #1f75c8;
  font-size: 20px;
  cursor: grab;
  z-index: 3;
}

.captcha-knob:active {
  cursor: grabbing;
}

.captcha-knob:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}

.captcha-actions {
  margin-top: 14px;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.dialog-btn {
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  border: 1px solid transparent;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.dialog-btn.is-ghost {
  border-color: #d8e4f2;
  background: #fff;
  color: #5f738a;
}

.dialog-btn.is-primary {
  background: #005bab;
  color: #fff;
}

@media (max-width: 560px) {
  .captcha-dialog {
    padding: 14px;
  }

  .captcha-head h3 {
    font-size: 18px;
  }
}
</style>
