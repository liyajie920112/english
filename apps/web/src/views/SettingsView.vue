<script setup lang="ts">
import WebShell from '../components/WebShell.vue';
import { useTheme, type ThemeMode } from '../composables/useTheme';

const { themeMode, resolvedTheme, setThemeMode } = useTheme();

const themeOptions: Array<{
  label: string;
  value: ThemeMode;
  description: string;
}> = [
  { label: '明亮模式', value: 'light', description: '适合白天使用，界面清爽明亮。' },
  { label: '暗黑模式', value: 'dark', description: '降低夜间使用的刺眼感，提升沉浸感。' },
  { label: '跟随系统', value: 'system', description: '自动跟随设备外观设置切换明暗模式。' },
];

function updateTheme(mode: ThemeMode) {
  setThemeMode(mode);
}
</script>

<template>
  <WebShell active-menu="settings">
    <div class="settings-page">
      <section class="settings-hero">
        <div>
          <p class="eyebrow">User Settings</p>
          <h1>用户设置</h1>
          <p class="intro">在这里统一管理界面偏好，让练习环境和你的设备习惯保持一致。</p>
        </div>
        <div class="hero-status">
          <span>当前外观</span>
          <strong>{{ resolvedTheme === 'dark' ? '暗黑' : '明亮' }}</strong>
        </div>
      </section>

      <section class="settings-grid">
        <article class="settings-card">
          <div class="card-head">
            <div>
              <p class="card-eyebrow">Appearance</p>
              <h2>主题模式</h2>
            </div>
            <span class="pill">{{ themeMode === 'system' ? '跟随系统' : themeMode === 'dark' ? '暗黑' : '明亮' }}</span>
          </div>

          <div class="theme-list">
            <button
              v-for="item in themeOptions"
              :key="item.value"
              type="button"
              :class="['theme-option', { active: themeMode === item.value }]"
              @click="updateTheme(item.value)"
            >
              <div>
                <strong>{{ item.label }}</strong>
                <p>{{ item.description }}</p>
              </div>
              <span class="radio-dot" />
            </button>
          </div>
        </article>

        <article class="settings-card secondary">
          <div class="card-head">
            <div>
              <p class="card-eyebrow">Profile</p>
              <h2>账号信息</h2>
            </div>
            <span class="pill soft">本地模式</span>
          </div>
          <div class="profile-box">
            <div class="avatar">鸟</div>
            <div>
              <strong>小鸟英语学习者</strong>
              <p>当前版本暂未接入独立账号中心，这里先承载本地设置能力。</p>
            </div>
          </div>
        </article>
      </section>
    </div>
  </WebShell>
</template>

<style scoped>
.settings-page {
  display: grid;
  gap: 16px;
}

.settings-hero {
  display: flex;
  justify-content: space-between;
  align-items: end;
  gap: 16px;
  padding: 24px 26px;
  border: 1px solid var(--border);
  border-radius: 22px;
  background:
    radial-gradient(circle at 0% 0%, color-mix(in srgb, var(--accent) 16%, transparent), transparent 34%),
    linear-gradient(135deg, var(--surface-1), color-mix(in srgb, var(--surface-2) 80%, var(--surface-1)));
  box-shadow: var(--shadow-soft);
}

.eyebrow,
.card-eyebrow {
  color: var(--muted);
  font-size: 12px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.settings-hero h1 {
  margin-top: 8px;
  font-size: clamp(32px, 5vw, 52px);
  color: var(--text);
}

.intro {
  margin-top: 10px;
  max-width: 640px;
  color: var(--muted);
  font-size: 16px;
  line-height: 1.6;
}

.hero-status {
  min-width: 160px;
  padding: 18px 20px;
  border-radius: 18px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface-1) 88%, transparent);
  display: grid;
  gap: 4px;
}

.hero-status span {
  color: var(--muted);
  font-size: 13px;
}

.hero-status strong {
  color: var(--text);
  font-size: 28px;
}

.settings-grid {
  display: grid;
  grid-template-columns: 1.5fr 1fr;
  gap: 16px;
}

.settings-card {
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface-1);
  padding: 22px;
  box-shadow: var(--shadow-soft);
}

.settings-card.secondary {
  background:
    radial-gradient(circle at 100% 0%, color-mix(in srgb, var(--accent) 10%, transparent), transparent 38%),
    var(--surface-1);
}

.card-head {
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: 12px;
}

.card-head h2 {
  margin-top: 6px;
  font-size: 28px;
  color: var(--text);
}

.pill {
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0 12px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 15%, var(--surface-2));
  color: var(--accent-strong);
  font-size: 13px;
  font-weight: 700;
}

.pill.soft {
  background: var(--surface-2);
  color: var(--muted);
}

.theme-list {
  margin-top: 18px;
  display: grid;
  gap: 12px;
}

.theme-option {
  border: 1px solid var(--border);
  background: var(--surface-2);
  border-radius: 16px;
  padding: 16px 18px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  text-align: left;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
}

.theme-option:hover {
  transform: translateY(-1px);
}

.theme-option.active {
  border-color: color-mix(in srgb, var(--accent) 60%, var(--border));
  background: color-mix(in srgb, var(--accent) 10%, var(--surface-2));
}

.theme-option strong {
  display: block;
  color: var(--text);
  font-size: 18px;
}

.theme-option p {
  margin-top: 6px;
  color: var(--muted);
  line-height: 1.5;
}

.radio-dot {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 2px solid color-mix(in srgb, var(--accent) 45%, var(--border));
  background: transparent;
  flex: none;
}

.theme-option.active .radio-dot {
  background: radial-gradient(circle, var(--accent) 0 45%, transparent 48%);
}

.profile-box {
  margin-top: 22px;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px;
  border-radius: 18px;
  background: var(--surface-2);
  border: 1px solid var(--border);
}

.avatar {
  width: 56px;
  height: 56px;
  border-radius: 18px;
  display: grid;
  place-items: center;
  background: linear-gradient(135deg, #fb923c, #f59e0b);
  color: #fff;
  font-size: 24px;
  font-weight: 800;
  flex: none;
}

.profile-box strong {
  color: var(--text);
  font-size: 18px;
}

.profile-box p {
  margin-top: 6px;
  color: var(--muted);
  line-height: 1.6;
}

@media (max-width: 980px) {
  .settings-hero,
  .settings-grid {
    grid-template-columns: 1fr;
  }

  .settings-hero {
    align-items: start;
  }

  .hero-status {
    min-width: 0;
    width: 100%;
  }
}
</style>
