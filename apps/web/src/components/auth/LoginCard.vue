<template>
  <section class="login-card">
    <slot />
  </section>
</template>

<style scoped>
.login-card {
  display: flex;
  width: min(760px, calc(100vw - 48px));
  height: min(780px, calc(100vh - 202px));
  min-height: 0;
  max-height: 100%;
  overflow: hidden;
  border: 1px solid rgba(255, 255, 255, 0.72);
  border-radius: 32px;
  background: rgba(255, 255, 255, 0.9);
  box-shadow:
    0 34px 90px rgba(0, 68, 132, 0.14),
    0 10px 34px rgba(26, 72, 112, 0.08);
  backdrop-filter: blur(18px);
}

@media (min-height: 1000px) {
  .login-card {
    height: min(840px, calc(100vh - 202px));
  }
}

@media (max-width: 1439px) {
  .login-card {
    width: min(620px, calc(100vw - 48px));
    height: min(720px, calc(100vh - 164px));
  }
}

@media (max-width: 1023px) {
  .login-card {
    width: 100%;
    height: auto;
    min-height: auto;
    max-height: none;
    overflow: visible;
    border-radius: 26px;
  }
}
</style>
