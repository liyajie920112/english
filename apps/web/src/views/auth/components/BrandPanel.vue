<script setup lang="ts">
withDefaults(
  defineProps<{
    hideIllustration?: boolean;
  }>(),
  {
    hideIllustration: false,
  },
);
</script>

<template>
  <section class="brand-panel" aria-label="小鸟英语品牌展示">
    <div class="brand-mark">
      <img class="brand-logo" src="/logo/auth-bird.png" alt="小鸟英语 Logo" />
      <div>
        <p class="brand-name">小鸟英语</p>
        <p class="brand-en">Bird English</p>
      </div>
    </div>

    <div class="brand-copy">
      <h1>
        <span>学英语，</span>
        <span>让世界听懂你</span>
      </h1>
      <p>小鸟英语，陪你快乐成长每一步</p>
    </div>

    <div v-if="!hideIllustration" class="bird-illustration" aria-hidden="true">
      <div class="cloud cloud-left"></div>
      <div class="cloud cloud-right"></div>
      <div class="bird bird-one"></div>
      <div class="bird bird-two"></div>
      <div class="city"></div>
      <div class="plant plant-left"></div>
      <div class="plant plant-right"></div>
      <div class="book-stack">
        <div class="mascot-wrap">
          <div class="cap"></div>
          <img class="mascot" src="/logo/xiaoniao-logo.png" alt="" />
          <div class="mini-book"></div>
        </div>
        <div class="book book-blue"><span>ENGLISH</span></div>
        <div class="book book-cream"></div>
        <div class="book book-white"></div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.brand-panel {
  position: relative;
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  padding: 54px 0 0 74px;
}

.brand-mark {
  z-index: 2;
  display: inline-flex;
  width: max-content;
  align-items: center;
  gap: 14px;
}

.brand-logo {
  width: 62px;
  height: 62px;
  object-fit: contain;
  filter: drop-shadow(0 8px 18px rgba(0, 91, 171, 0.16));
}

.brand-name {
  margin: 0;
  color: #052d55;
  font-size: 28px;
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.04em;
}

.brand-en {
  margin: 5px 0 0;
  color: #1c496e;
  font-size: 16px;
  font-weight: 400;
  line-height: 1;
  text-align: center;
}

.brand-copy {
  position: relative;
  z-index: 2;
  margin-top: 92px;
  max-width: 520px;
  color: #07345f;
}

.brand-copy h1 {
  margin: 0;
  display: flex;
  flex-direction: column;
  font-size: clamp(42px, 3.35vw, 58px);
  font-weight: 900;
  line-height: 1.22;
  letter-spacing: -0.055em;
}

.brand-copy p {
  margin: 22px 0 0;
  color: #245276;
  font-size: 21px;
  font-weight: 500;
  letter-spacing: -0.02em;
}

.bird-illustration {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

.cloud {
  position: absolute;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.86);
  filter: blur(0.5px);
  box-shadow:
    42px -18px 0 14px rgba(255, 255, 255, 0.86),
    90px 0 0 8px rgba(255, 255, 255, 0.78);
}

.cloud-left {
  left: -20px;
  bottom: 360px;
  width: 148px;
  height: 86px;
}

.cloud-right {
  right: 78px;
  bottom: 274px;
  width: 112px;
  height: 58px;
  opacity: 0.68;
}

.bird {
  position: absolute;
  width: 58px;
  height: 22px;
  border-top: 5px solid rgba(0, 91, 171, 0.35);
  border-radius: 50%;
}

.bird::after {
  position: absolute;
  right: -34px;
  top: -5px;
  width: 58px;
  height: 22px;
  border-top: 5px solid rgba(0, 91, 171, 0.3);
  border-radius: 50%;
  content: '';
}

.bird-one {
  right: 298px;
  top: 328px;
}

.bird-two {
  right: 386px;
  top: 422px;
  transform: scale(0.72);
}

.city {
  position: absolute;
  right: 70px;
  bottom: 206px;
  width: 360px;
  height: 220px;
  opacity: 0.34;
  background:
    linear-gradient(to top, rgba(0, 91, 171, 0.2), rgba(0, 91, 171, 0.2)) 0 126px / 56px 94px no-repeat,
    linear-gradient(to top, rgba(0, 91, 171, 0.18), rgba(0, 91, 171, 0.18)) 78px 82px / 74px 138px no-repeat,
    linear-gradient(to top, rgba(0, 91, 171, 0.22), rgba(0, 91, 171, 0.22)) 176px 20px / 72px 200px no-repeat,
    linear-gradient(to top, rgba(0, 91, 171, 0.16), rgba(0, 91, 171, 0.16)) 270px 110px / 72px 110px no-repeat;
}

.plant {
  position: absolute;
  bottom: 116px;
  width: 210px;
  height: 190px;
  border-radius: 70% 30% 70% 30%;
  background: linear-gradient(135deg, rgba(42, 164, 140, 0.86), rgba(141, 211, 146, 0.52));
  filter: blur(0.1px);
}

.plant-left {
  left: -70px;
  transform: rotate(-22deg);
}

.plant-right {
  right: -68px;
  transform: rotate(18deg);
}

.book-stack {
  position: absolute;
  left: min(330px, 36vw);
  bottom: 94px;
  width: 500px;
  height: 520px;
}

.mascot-wrap {
  position: absolute;
  left: 118px;
  bottom: 178px;
  width: 244px;
  height: 270px;
}

.mascot {
  position: absolute;
  left: 30px;
  bottom: 28px;
  width: 190px;
  height: 190px;
  object-fit: contain;
  filter: drop-shadow(0 20px 32px rgba(0, 91, 171, 0.2));
}

.cap {
  position: absolute;
  left: 70px;
  top: 0;
  z-index: 2;
  width: 150px;
  height: 58px;
  background: #1d334d;
  clip-path: polygon(0 44%, 55% 0, 100% 36%, 44% 84%);
  transform: rotate(-8deg);
  filter: drop-shadow(0 10px 10px rgba(19, 51, 82, 0.16));
}

.cap::after {
  position: absolute;
  right: 18px;
  bottom: -26px;
  width: 3px;
  height: 42px;
  background: #f8bd28;
  content: '';
}

.mini-book {
  position: absolute;
  left: 92px;
  bottom: 30px;
  z-index: 3;
  width: 102px;
  height: 76px;
  border-radius: 7px 13px 13px 7px;
  background: linear-gradient(90deg, #1d65c7 0 48%, #276fda 48% 100%);
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.12);
}

.mini-book::after {
  position: absolute;
  right: 10px;
  top: 20px;
  color: #ffffff;
  font-size: 14px;
  font-weight: 900;
  content: 'ENGLISH';
  transform: rotate(-9deg);
}

.book {
  position: absolute;
  left: 54px;
  width: 380px;
  border-radius: 12px;
  box-shadow: 0 18px 36px rgba(0, 91, 171, 0.16);
}

.book-blue {
  bottom: 86px;
  height: 82px;
  background: linear-gradient(180deg, #2d7ee2, #1d63bf);
}

.book-blue span {
  position: absolute;
  right: 66px;
  top: 24px;
  color: #ffffff;
  font-size: 26px;
  font-weight: 900;
}

.book-cream {
  bottom: 42px;
  height: 58px;
  background: linear-gradient(180deg, #fff4c8, #f2c253);
}

.book-white {
  bottom: 0;
  height: 58px;
  background: linear-gradient(180deg, #fff, #e7f0ff);
  border: 4px solid rgba(36, 103, 195, 0.75);
}

@media (max-width: 1439px) {
  .brand-panel {
    padding-left: 48px;
  }

  .brand-copy {
    margin-top: 64px;
  }

  .book-stack {
    left: 24vw;
    transform: scale(0.86);
    transform-origin: bottom left;
  }
}

@media (max-width: 1023px) {
  .brand-panel {
    min-height: 420px;
    padding: 34px 36px 0;
  }

  .brand-copy {
    margin-top: 48px;
  }

  .bird-illustration {
    opacity: 0.42;
  }
}
</style>
