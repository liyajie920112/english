<script setup lang="ts">
defineEmits<{
  trial: [];
  navigate: [id: string];
}>();
</script>

<template>
  <footer class="landing-footer">
    <div class="landing-footer__cta">
      <div>
        <span>准备好继续了吗？</span>
        <h2>把下一句，也练会。</h2>
      </div>
      <button type="button" @click="$emit('trial')">免费开始学习</button>
    </div>

    <div class="landing-footer__bottom">
      <button type="button" class="landing-footer__brand" @click="$emit('navigate', 'top')">
        <img src="/logo/xiaoniao-logo.png" alt="" />
        <img src="/logo/xiaoniao-text-black.png" alt="小鸟英语" />
      </button>
      <nav aria-label="法律与备案信息">
        <a href="/legal/privacy">隐私政策</a>
        <a href="/legal/terms">用户协议</a>
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">鲁ICP备2026029852号-1</a>
        <a
          class="landing-footer__public-security"
          href="https://beian.mps.gov.cn/#/query/webSearch?code=37169202000137"
          target="_blank"
          rel="noreferrer"
        >
          <img src="/images/public-security-record.png" alt="" />
          <span>鲁公网安备37169202000137号</span>
        </a>
      </nav>
      <span>© 2026 小鸟英语</span>
    </div>
  </footer>
</template>

<style scoped>
.landing-footer {
  border-top: 1px solid #dce7f5;
  background: #fff;
}

.landing-footer__cta {
  display: flex;
  width: min(1100px, calc(100% - 64px));
  min-height: 170px;
  margin: 0 auto;
  align-items: center;
  justify-content: space-between;
  gap: 32px;
}

.landing-footer__cta span {
  color: #126fe4;
  font-size: 13px;
  font-weight: 850;
}

.landing-footer__cta h2 {
  margin: 8px 0 0;
  color: #0b1f42;
  font-size: clamp(30px, 4vw, 46px);
  font-weight: 900;
  letter-spacing: -0.06em;
}

.landing-footer__cta button {
  min-width: 160px;
  height: 48px;
  border: 1px solid #126fe4;
  border-radius: 11px;
  background: #126fe4;
  color: #fff;
  font-size: 15px;
  font-weight: 850;
  box-shadow: 0 12px 28px rgba(18, 111, 228, 0.2);
}

.landing-footer__bottom {
  display: grid;
  width: min(1100px, calc(100% - 64px));
  min-height: 88px;
  margin: 0 auto;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: 26px;
  border-top: 1px solid #e4edf8;
  color: #7b8ba1;
  font-size: 12px;
}

.landing-footer__brand {
  display: inline-flex;
  width: max-content;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  padding: 0;
}

.landing-footer__brand img:first-child {
  width: 30px;
  height: 30px;
}

.landing-footer__brand img:last-child {
  width: 82px;
}

.landing-footer__bottom nav {
  display: flex;
  gap: 20px;
}

.landing-footer__bottom a {
  color: #60728d;
  text-decoration: none;
}

.landing-footer__public-security {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.landing-footer__public-security img {
  width: 14px;
  height: 16px;
  object-fit: contain;
}

@media (max-width: 760px) {
  .landing-footer__cta,
  .landing-footer__bottom {
    width: min(100% - 28px, 560px);
  }

  .landing-footer__cta {
    align-items: flex-start;
    flex-direction: column;
    justify-content: center;
    padding: 38px 0;
  }

  .landing-footer__cta button {
    width: 100%;
  }

  .landing-footer__bottom {
    grid-template-columns: 1fr;
    gap: 16px;
    padding: 28px 0;
  }

  .landing-footer__bottom nav {
    flex-wrap: wrap;
  }
}
</style>
