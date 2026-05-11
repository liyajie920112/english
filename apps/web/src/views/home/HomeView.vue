<script setup lang="ts">
import confetti from 'canvas-confetti';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Icon } from '@iconify/vue';
import { getLearnedCoursesOverview, getLearnedCoursesStats, getTodayDailyQuote } from '../../api/content';
import type { CheckinPanel, LearnedCourseOverview, LearningStatsResponse } from '../../api/types';
import WebShell from '../../components/WebShell.vue';
import { useAuth } from '../../composables/useAuth';
import { useRouter } from 'vue-router';
import { getMembershipTierLabel } from '../../config/membership';

const { currentUser, appConfig, ensureAuthLoaded, checkinVipToday, loadCheckinPanel } = useAuth();
const router = useRouter();
const courses = ref<LearnedCourseOverview[]>([]);
const learningStats = ref<LearningStatsResponse | null>(null);
const checkinModalOpen = ref(false);
const checkinSuccessModalOpen = ref(false);
const checkinSubmitting = ref(false);
const checkinNotice = ref('');
const checkinSuccessTitle = ref('签到成功');
const checkinSuccessMessage = ref('今天也在稳步前进，继续保持这份学习节奏。');
const checkinMonth = ref(new Date());
const checkinPanel = ref<CheckinPanel | null>(null);
const checkinPanelLoading = ref(false);
const dailyQuoteText = ref('Little by little, one travels far.');
const dailyQuoteChinese = ref('一点一滴，行而不辍，终至千里。');
type CheckinCalendarDay = {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  signed: boolean;
  minutes: number;
  sessions: number;
};
const weekdayLabels = ['日', '一', '二', '三', '四', '五', '六'];
const coverThemes = [
  'from-[#fff6dc] via-[#f8f3e8] to-[#e7f0ff]',
  'from-[#eef7ff] via-[#f7fbff] to-[#e8edf9]',
  'from-[#fff4ec] via-[#f8f3ef] to-[#edf5ff]',
  'from-[#f4f7ff] via-[#f6f5f4] to-[#e7eef8]',
];
let checkinSuccessTimer: number | null = null;

onMounted(() => {
  void ensureAuthLoaded();
  void loadRecentCourses();
  void loadLearningStats();
  void refreshCheckinPanel();
  void loadDailyQuote();
});

const userDisplayName = computed(() => currentUser.value?.name?.trim() || '学习者');

const userAvatarUrl = computed(() => {
  const avatar = currentUser.value?.avatarUrl?.trim();
  if (avatar) return avatar;
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(userDisplayName.value)}&background=2f7cf6&color=fff`;
});

const userTier = computed<'FREE' | 'VIP' | 'PERMANENT_VIP'>(() => {
  const user = currentUser.value as Record<string, unknown> | null;
  if (!user) return 'FREE';

  const permanentVip =
    user.isPermanentVip ??
    user.permanentVip ??
    user.vipPermanent ??
    user.vipLifetime ??
    user.isLifetimeVip ??
    user.membershipPermanent;

  if (permanentVip === true) return 'PERMANENT_VIP';

  const vipExpireRaw =
    user.vipExpireAt ??
    user.vipExpiresAt ??
    user.vipExpiredAt ??
    user.vipEndAt ??
    user.membershipExpireAt ??
    user.membershipExpiresAt;

  if (typeof vipExpireRaw === 'string' || typeof vipExpireRaw === 'number') {
    const expireAt = new Date(vipExpireRaw).getTime();
    if (Number.isFinite(expireAt) && expireAt > Date.now()) return 'VIP';
    return 'FREE';
  }

  const rawLevel =
    user.userLevel ?? user.membershipLevel ?? user.memberLevel ?? user.plan ?? user.tier ?? user.level ?? null;
  if (typeof rawLevel === 'string') {
    const normalized = rawLevel.trim().toUpperCase();
    if (normalized.includes('VIP')) return 'VIP';
  }

  const rawIsVip = user.isVip;
  if (typeof rawIsVip === 'boolean') return rawIsVip ? 'VIP' : 'FREE';

  return 'FREE';
});

const userTierLabel = computed(() => {
  return getMembershipTierLabel(userTier.value);
});

const todayPracticeSeconds = computed(() =>
  courses.value.reduce((sum, course) => sum + (course.todayPracticeSeconds || 0), 0),
);
const freeDailyQuotaSeconds = computed(() => Math.max(0, appConfig.value?.freeDailyQuotaSeconds ?? 1800));
const todayPracticeMinutesText = computed(() => Math.max(0, Math.floor(todayPracticeSeconds.value / 60)));
const quotaMinutesText = computed(() => Math.floor(freeDailyQuotaSeconds.value / 60));
const unlimitedQuota = computed(() => userTier.value === 'VIP' || userTier.value === 'PERMANENT_VIP');
const quotaValueText = computed(() => {
  if (unlimitedQuota.value) return `${todayPracticeMinutesText.value} /`;
  return `${todayPracticeMinutesText.value} / ${quotaMinutesText.value} 分钟`;
});

const greetingText = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return '上午好';
  if (hour < 18) return '下午好';
  return '晚上好';
});

const statsRange = ref<'today' | 'week' | 'month'>('today');

function formatPracticeDuration(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours}小时${minutes}分钟`;
  return `${minutes}分钟`;
}

const currentStats = computed(() => {
  const range = learningStats.value?.[statsRange.value];
  if (!range) {
    return [
      { label: '学习时长', value: '--', icon: 'solar:clock-circle-bold-duotone' },
      { label: '学习天数', value: '--', icon: 'solar:calendar-mark-linear' },
      { label: '学习章节', value: '--', icon: 'solar:book-bookmark-bold-duotone' },
      { label: '连续天数', value: '--', icon: 'solar:fire-bold-duotone' },
    ];
  }
  return [
    { label: '学习时长', value: formatPracticeDuration(range.practiceSeconds), icon: 'solar:clock-circle-bold-duotone' },
    { label: '学习天数', value: `${range.activeDays} 天`, icon: 'solar:calendar-mark-linear' },
    { label: '学习章节', value: `${range.practicedChapterCount} 节`, icon: 'solar:book-bookmark-bold-duotone' },
    { label: '连续天数', value: `${range.streakDays} 天`, icon: 'solar:fire-bold-duotone' },
  ];
});
const checkinMonthLabel = computed(() => `${checkinMonth.value.getFullYear()}年${checkinMonth.value.getMonth() + 1}月`);
const signedTodayOnHome = computed(() => Boolean(checkinPanel.value?.signedToday));

const checkinCalendarDays = computed<CheckinCalendarDay[]>(() => {
  const monthDate = checkinMonth.value;
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const firstWeekday = firstDay.getDay();
  const start = new Date(firstDay);
  start.setDate(firstDay.getDate() - firstWeekday);
  const signedSet = new Set(checkinPanel.value?.monthSignedDateKeys || []);
  const todayKey = toDateKey(new Date());

  return Array.from({ length: 42 }, (_, idx) => {
    const date = new Date(start);
    date.setDate(start.getDate() + idx);
    const dateKey = toDateKey(date);
    return {
      dateKey,
      dayNumber: date.getDate(),
      inCurrentMonth: date.getMonth() === month,
      isToday: dateKey === todayKey,
      signed: signedSet.has(dateKey),
      minutes: 0,
      sessions: 0,
    };
  });
});

const recentCourses = computed(() =>
  courses.value
    .filter((item) => Boolean(item.lastPracticedAt))
    .sort((a, b) => new Date(b.lastPracticedAt as string).getTime() - new Date(a.lastPracticedAt as string).getTime())
    .slice(0, 4),
);

async function loadRecentCourses() {
  try {
    courses.value = await getLearnedCoursesOverview();
  } catch {
    courses.value = [];
  }
}

async function loadLearningStats() {
  try {
    learningStats.value = await getLearnedCoursesStats();
  } catch {
    learningStats.value = null;
  }
}

async function loadDailyQuote() {
  try {
    const quote = await getTodayDailyQuote();
    const text = quote?.englishText?.trim();
    const chinese = quote?.chineseText?.trim();
    if (text) {
      dailyQuoteText.value = text;
    }
    if (chinese) {
      dailyQuoteChinese.value = chinese;
    }
  } catch {
    dailyQuoteText.value = 'Little by little, one travels far.';
    dailyQuoteChinese.value = '一点一滴，行而不辍，终至千里。';
  }
}

function formatLastPractice(value?: string | null) {
  if (!value) return '还未开始';
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  return `${days}天前`;
}

function getTheme(index: number) {
  return coverThemes[index % coverThemes.length];
}

function openCourse(coursePublicId: string) {
  router.push({ name: 'course-mine', params: { coursePublicId } });
}

function openCheckinModal() {
  checkinNotice.value = '';
  checkinMonth.value = new Date();
  checkinModalOpen.value = true;
  void refreshCheckinPanel();
}

function closeCheckinModal() {
  if (checkinSubmitting.value) return;
  checkinModalOpen.value = false;
}

function closeCheckinModalImmediately() {
  checkinModalOpen.value = false;
}

function switchCheckinMonth(offset: number) {
  const next = new Date(checkinMonth.value);
  next.setMonth(next.getMonth() + offset);
  checkinMonth.value = next;
  void refreshCheckinPanel();
}

async function submitVipCheckin() {
  if (checkinSubmitting.value || checkinPanel.value?.signedToday) return;
  checkinSubmitting.value = true;
  checkinNotice.value = '';
  try {
    const result = await checkinVipToday();
    checkinPanel.value = result.checkinPanel;
    checkinNotice.value = result.alreadyCheckedIn ? '今日已签到' : '签到成功，VIP 已增加 1 天';
    closeCheckinModalImmediately();
    if (!result.alreadyCheckedIn) {
      openCheckinSuccessCelebration(result.checkinPanel?.streakDays || 1);
    }
  } catch (error: any) {
    checkinNotice.value = error?.response?.data?.message || error?.message || '签到失败，请稍后再试';
  } finally {
    checkinSubmitting.value = false;
  }
}

function closeCheckinSuccessModal() {
  checkinSuccessModalOpen.value = false;
}

function playCheckinSuccessAudio() {
  const audio = new Audio('/sounds/practice-finish.mp3');
  audio.preload = 'auto';
  audio.volume = 0.92;
  audio.currentTime = 0;
  void audio.play().catch(() => undefined);
}

function launchCheckinFireworks() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const endAt = Date.now() + 3000;
  if (checkinSuccessTimer) {
    window.clearInterval(checkinSuccessTimer);
    checkinSuccessTimer = null;
  }
  const shoot = () => {
    const leftX = 0.18 + Math.random() * 0.07;
    const rightX = 0.75 + Math.random() * 0.07;
    const y = 0.36 + Math.random() * 0.06;
    confetti({
      particleCount: 12,
      startVelocity: 44,
      spread: 60,
      ticks: 120,
      scalar: 1.05,
      zIndex: 260,
      colors: ['#2f7cf6', '#57b2ff', '#58d9b0', '#ffd166', '#ff9f43', '#ffffff'],
      origin: { x: leftX, y },
    });
    confetti({
      particleCount: 12,
      startVelocity: 44,
      spread: 60,
      ticks: 120,
      scalar: 1.05,
      zIndex: 260,
      colors: ['#2f7cf6', '#57b2ff', '#58d9b0', '#ffd166', '#ff9f43', '#ffffff'],
      origin: { x: rightX, y },
    });
    if (Date.now() >= endAt && checkinSuccessTimer) {
      window.clearInterval(checkinSuccessTimer);
      checkinSuccessTimer = null;
    }
  };
  shoot();
  checkinSuccessTimer = window.setInterval(shoot, 260);
}

function openCheckinSuccessCelebration(streakDays: number) {
  checkinSuccessTitle.value = '签到成功';
  checkinSuccessMessage.value =
    streakDays > 1 ? `太棒了！你已经连续学习 ${streakDays} 天，状态越来越稳。` : '开了个好头！今天也在认真向前，继续保持。';
  checkinSuccessModalOpen.value = true;
  playCheckinSuccessAudio();
  launchCheckinFireworks();
}

async function refreshCheckinPanel() {
  checkinPanelLoading.value = true;
  try {
    checkinPanel.value = await loadCheckinPanel(checkinMonth.value.getFullYear(), checkinMonth.value.getMonth() + 1);
  } catch (error: any) {
    checkinNotice.value = error?.response?.data?.message || error?.message || '签到信息加载失败';
  } finally {
    checkinPanelLoading.value = false;
  }
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

onBeforeUnmount(() => {
  if (checkinSuccessTimer) {
    window.clearInterval(checkinSuccessTimer);
    checkinSuccessTimer = null;
  }
});

</script>

<template>
  <WebShell active-menu="home">
    <main class="home-empty">
      <section class="user-card">
        <img class="user-avatar-image" :src="userAvatarUrl" :alt="userDisplayName" />
        <div class="user-meta">
          <h2>{{ userDisplayName }}，{{ greetingText }}</h2>
          <div class="user-tier-row">
            <span
              class="tier-badge"
              :class="userTier === 'PERMANENT_VIP' ? 'tier-permanent' : userTier === 'VIP' ? 'tier-vip' : 'tier-free'"
            >
              {{ userTierLabel }}
            </span>
          </div>
        </div>
        <div class="quote-panel">
          <span class="quote-icon"><Icon icon="solar:book-2-bold-duotone" /></span>
          <div class="quote-content tooltip tooltip-bottom" :data-tip="dailyQuoteChinese">
            <span class="quote-label">每日金句</span>
            <p class="quote-text">{{ dailyQuoteText }}</p>
          </div>
        </div>
        <div class="quota-panel">
          <span class="quota-icon"><Icon icon="solar:clock-circle-bold-duotone" /></span>
          <div class="quota-text">
            <span class="quota-label">今日配额</span>
            <strong class="quota-value">
              <template v-if="unlimitedQuota">
                {{ quotaValueText }}
                <span class="quota-infinity-wrap" aria-hidden="true">
                  <svg class="quota-infinity-svg" viewBox="0 0 32 20" fill="none">
                    <defs>
                      <linearGradient id="quotaInfinityGradient" x1="2.5" y1="10" x2="29.5" y2="10" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stop-color="#3bb5ff" />
                        <stop offset="45%" stop-color="#6f79ff" />
                        <stop offset="100%" stop-color="#48d597" />
                      </linearGradient>
                    </defs>
                    <path
                      id="quotaInfinityPath"
                      d="M2.5 10C2.5 6.686 5.186 4 8.5 4C12.4 4 14.8 9.4 16 10C17.2 10.6 19.6 16 23.5 16C26.814 16 29.5 13.314 29.5 10C29.5 6.686 26.814 4 23.5 4C19.6 4 17.2 9.4 16 10C14.8 10.6 12.4 16 8.5 16C5.186 16 2.5 13.314 2.5 10Z"
                      class="quota-infinity-path"
                    />
                    <circle class="quota-infinity-glint" r="2.8">
                      <animateMotion dur="2.8s" repeatCount="indefinite" rotate="auto">
                        <mpath href="#quotaInfinityPath" />
                      </animateMotion>
                    </circle>
                  </svg>
                </span>
                <span>不限时</span>
              </template>
              <template v-else>{{ quotaValueText }}</template>
            </strong>
          </div>
        </div>
        <button
          type="button"
          class="checkin-btn"
          :class="{ 'is-vip-signed': signedTodayOnHome }"
          @click="openCheckinModal"
        >
          {{ signedTodayOnHome ? '今日VIP已到账' : '签到获取VIP' }}
        </button>
      </section>

      <section class="stats-card">
        <div class="stats-head">
          <h3>学习统计</h3>
          <div class="stats-tabs">
            <button type="button" :class="{ active: statsRange === 'today' }" @click="statsRange = 'today'">今天</button>
            <button type="button" :class="{ active: statsRange === 'week' }" @click="statsRange = 'week'">本周</button>
            <button type="button" :class="{ active: statsRange === 'month' }" @click="statsRange = 'month'">本月</button>
          </div>
        </div>
        <div class="stats-grid">
          <article v-for="item in currentStats" :key="item.label" class="stats-item">
            <span class="stats-item-icon"><Icon :icon="item.icon" /></span>
            <div class="stats-item-body">
              <p>{{ item.label }}</p>
              <strong>{{ item.value }}</strong>
            </div>
          </article>
        </div>
      </section>

      <section class="recent-card">
        <div class="recent-head">
          <h3>最近练习</h3>
        </div>
        <div v-if="recentCourses.length" class="recent-grid">
          <article
            v-for="(course, idx) in recentCourses"
            :key="course.publicId"
            class="mine-course-card group"
            @click="openCourse(course.publicId)"
          >
            <figure class="course-cover bg-gradient-to-br" :class="getTheme(idx)">
              <img v-if="course.coverUrl" :src="course.coverUrl" :alt="course.title" />
              <div v-else class="fallback-cover">
                <Icon icon="solar:book-2-bold-duotone" />
                <span>小鸟英语</span>
              </div>
            </figure>
            <div class="course-body">
              <div class="course-card-meta">
                <div class="course-study-line">
                  <span>已学 {{ course.progressPercent }}%</span>
                  <i></i>
                  <span>{{ course.completedChapterCount }}/{{ course.chapterCount }} 课节</span>
                </div>
                <span>{{ formatLastPractice(course.lastPracticedAt) }}</span>
              </div>
              <div class="course-divider"></div>
              <div class="course-title-row">
                <h2>{{ course.title }}</h2>
              </div>
            </div>
          </article>
        </div>
        <div v-else class="recent-empty">暂无最近练习课程</div>
      </section>
    </main>
    <div v-if="checkinModalOpen" class="modal modal-open z-[170]">
      <section class="modal-box checkin-modal">
        <header class="checkin-modal-head">
          <div class="checkin-modal-title-wrap">
            <span class="checkin-modal-title-icon">
              <Icon icon="solar:stars-line-duotone" />
            </span>
            <div>
              <h3>签到日历</h3>
              <p>坚持每天签到，点亮你的学习连续天数</p>
            </div>
          </div>
          <button type="button" class="checkin-close-btn" :disabled="checkinSubmitting" aria-label="关闭签到日历" @click="closeCheckinModal">
            <Icon icon="lucide:x" />
          </button>
        </header>
        <div class="checkin-calendar-head">
          <button type="button" class="month-switch-lite" :disabled="checkinPanelLoading" aria-label="上个月" @click="switchCheckinMonth(-1)">
            <Icon icon="solar:alt-arrow-left-linear" />
          </button>
          <strong>{{ checkinMonthLabel }}</strong>
          <button type="button" class="month-switch-lite" :disabled="checkinPanelLoading" aria-label="下个月" @click="switchCheckinMonth(1)">
            <Icon icon="solar:alt-arrow-right-linear" />
          </button>
        </div>
        <div class="checkin-weekdays">
          <span v-for="day in weekdayLabels" :key="day">{{ day }}</span>
        </div>
        <div v-if="checkinPanelLoading" class="checkin-days checkin-days-skeleton" aria-hidden="true">
          <span v-for="index in 42" :key="`sk-${index}`" class="skeleton h-11 rounded-xl"></span>
        </div>
        <div v-else class="checkin-days">
          <button
            v-for="day in checkinCalendarDays"
            :key="day.dateKey"
            type="button"
            class="checkin-day"
            :class="{ muted: !day.inCurrentMonth, today: day.isToday, signed: day.signed }"
            tabindex="-1"
          >
            <span class="day-num">{{ day.dayNumber }}</span>
            <Icon v-if="day.signed" class="day-vip-icon" icon="solar:crown-bold-duotone" />
          </button>
        </div>
        <p v-if="checkinNotice" class="checkin-notice">{{ checkinNotice }}</p>
        <footer class="checkin-modal-actions">
          <button
            type="button"
            class="btn btn-primary rounded-xl px-6"
            :disabled="checkinSubmitting || checkinPanelLoading || checkinPanel?.signedToday"
            @click="submitVipCheckin"
          >
            {{ checkinPanel?.signedToday ? '今日已签到' : checkinSubmitting ? '签到中...' : '立即签到' }}
          </button>
        </footer>
      </section>
      <button type="button" class="modal-backdrop" :disabled="checkinSubmitting" @click="closeCheckinModal">关闭</button>
    </div>
    <div v-if="checkinSuccessModalOpen" class="modal modal-open z-[180]">
      <section class="modal-box checkin-success-modal">
        <div class="checkin-success-glow"></div>
        <header class="checkin-success-head">
          <span class="checkin-success-icon">
            <Icon icon="solar:medal-star-bold-duotone" />
          </span>
          <div>
            <h3>{{ checkinSuccessTitle }}</h3>
            <p>{{ checkinSuccessMessage }}</p>
          </div>
        </header>
        <div class="checkin-success-badges">
          <span class="checkin-success-badge">
            <Icon icon="solar:star-shine-bold-duotone" />
            学习热情 +1
          </span>
          <span class="checkin-success-badge">
            <Icon icon="solar:chart-2-bold-duotone" />
            进度持续累积
          </span>
        </div>
        <footer class="checkin-success-actions">
          <button type="button" class="btn btn-primary rounded-xl px-8" @click="closeCheckinSuccessModal">继续学习</button>
        </footer>
      </section>
      <button type="button" class="modal-backdrop" @click="closeCheckinSuccessModal">关闭</button>
    </div>
  </WebShell>
</template>

<style scoped>
.home-empty {
  width: min(100%, 1280px);
  min-height: auto;
  margin: 0 auto;
  padding: 8px;
  display: grid;
  gap: 10px;
  grid-auto-rows: max-content;
}

.user-card {
  display: flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 14px;
  border-radius: 14px;
  border: 1px solid #e7edf8;
  background: #ffffff;
  box-shadow: 0 8px 22px rgba(36, 72, 142, 0.08);
  padding: 16px;
}

.user-meta {
  flex: 0 1 240px;
  min-width: 0;
}

.user-avatar {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: linear-gradient(140deg, #5ea4ff, #2f7cf6);
  color: #fff;
  font-size: 20px;
  font-weight: 800;
  display: grid;
  place-items: center;
}

.user-avatar-image {
  width: 48px;
  height: 48px;
  border-radius: 999px;
  object-fit: cover;
  border: 1px solid #dfe8f8;
  background: #eff4fd;
}

.user-meta h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 750;
  letter-spacing: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-tier-row {
  margin-top: 6px;
}

.tier-badge {
  display: inline-flex;
  align-items: center;
  height: 22px;
  border-radius: 999px;
  padding: 0 10px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0;
}

.tier-free {
  border: 1px solid #d8e1ef;
  background: linear-gradient(145deg, #f7f9fd, #eff4fb);
  color: #5b6b84;
}

.tier-vip {
  border: 1px solid #f3d08c;
  background: linear-gradient(140deg, #fff7de, #ffe6b3);
  color: #8e5b10;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.tier-permanent {
  border: 1px solid #e8a74a;
  background: linear-gradient(140deg, #ffe8b0, #ffc86b);
  color: #6d3f05;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    0 4px 10px rgba(232, 167, 74, 0.28);
}

.quota-panel {
  flex: 0 1 220px;
  min-width: 180px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding-right: 0;
}

.quote-panel {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 8px;
}

.quote-icon {
  flex-shrink: 0;
  display: inline-grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: linear-gradient(145deg, #ebfbf5, #dcf7ee);
  color: #1f9b74;
  font-size: 32px;
}

.quote-content {
  min-width: 0;
  display: grid;
  gap: 4px;
}

.quote-label {
  color: #7c8ca4;
  font-size: 12px;
  font-weight: 600;
}

.quote-text {
  margin: 0;
  color: #344a72;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.quota-icon {
  display: inline-grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 14px;
  background: linear-gradient(145deg, #e9f2ff, #f5f9ff);
  color: #2f7cf6;
  font-size: 32px;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    0 8px 18px rgba(47, 124, 246, 0.18);
}

.quota-text {
  display: grid;
  gap: 4px;
}

.quota-label {
  color: #73839c;
  font-size: 12px;
  font-weight: 600;
}

.quota-value {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #1f3f78;
  font-size: 18px;
  font-weight: 800;
  letter-spacing: 0;
  white-space: nowrap;
}

.quota-infinity-icon {
  font-size: 18px;
  color: #2f7cf6;
  filter: drop-shadow(0 0 4px rgba(47, 124, 246, 0.45));
}

.quota-infinity-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 16px;
}

.quota-infinity-svg {
  width: 24px;
  height: 16px;
  overflow: visible;
}

.quota-infinity-path {
  stroke: url(#quotaInfinityGradient);
  stroke-width: 2.3;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 0 4px rgba(111, 121, 255, 0.32));
}

.quota-infinity-glint {
  fill: #ffd76a;
  filter:
    drop-shadow(0 0 6px rgba(255, 215, 106, 0.98))
    drop-shadow(0 0 12px rgba(255, 215, 106, 0.9))
    drop-shadow(0 0 20px rgba(74, 152, 255, 0.62));
}

.checkin-btn {
  flex-shrink: 0;
  white-space: nowrap;
  height: 38px;
  border-radius: 12px;
  border: 1px solid #2f7cf6;
  background: linear-gradient(135deg, #52a3ff, #2f7cf6 48%, #275ee8);
  color: #fff;
  padding: 0 16px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.38),
    0 10px 20px rgba(47, 124, 246, 0.32);
  transition:
    transform 140ms ease,
    box-shadow 180ms ease,
    filter 180ms ease;
}

.checkin-btn:hover {
  transform: translateY(-1px) scale(1.01);
  filter: saturate(1.08);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.48),
    0 14px 28px rgba(47, 124, 246, 0.42);
}

.checkin-btn.is-vip-signed {
  border-color: #e5ab3b;
  background: linear-gradient(135deg, #ffe8a7, #ffcc61 48%, #f2a933);
  color: #6b4205;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.72),
    0 12px 26px rgba(242, 169, 51, 0.35);
}

.checkin-btn.is-vip-signed:hover {
  filter: saturate(1.06);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.78),
    0 14px 30px rgba(242, 169, 51, 0.42);
}

.checkin-modal {
  width: min(92vw, 640px);
  max-width: 640px;
  border-radius: 20px;
  border: 1px solid #d7e5ff;
  background:
    radial-gradient(circle at 85% 6%, rgba(84, 163, 255, 0.22), transparent 32%),
    radial-gradient(circle at 14% 92%, rgba(82, 211, 170, 0.18), transparent 30%),
    #ffffff;
  box-shadow:
    0 24px 56px rgba(27, 64, 128, 0.2),
    inset 0 1px 0 rgba(255, 255, 255, 0.8);
  overflow: hidden;
}

.checkin-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 2px 2px 8px;
  border-bottom: 1px dashed #dce8fb;
}

.checkin-close-btn {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  align-self: flex-start;
  margin-top: -2px;
  border: 0;
  background: transparent;
  color: #7c8ca4;
  display: inline-grid;
  place-items: center;
  font-size: 20px;
  cursor: pointer;
  transition: color 160ms ease, transform 160ms ease;
}

.checkin-close-btn:hover {
  color: #425e8c;
  transform: translateY(-1px);
}

.checkin-close-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.checkin-modal-title-wrap {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
}

.checkin-modal-title-icon {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 12px;
  display: inline-grid;
  place-items: center;
  font-size: 19px;
  color: #2f7cf6;
  background: linear-gradient(150deg, #edf5ff, #dff0ff);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.88),
    0 8px 18px rgba(52, 123, 255, 0.18);
}

.checkin-modal-head h3 {
  margin: 0;
  font-size: 20px;
  font-weight: 760;
  letter-spacing: 0.01em;
}

.checkin-modal-head p {
  margin: 3px 0 0;
  color: #5f7598;
  font-size: 12px;
  font-weight: 600;
}

.checkin-calendar-head {
  margin-top: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.month-switch-lite {
  width: 24px;
  height: 24px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #5f7698;
  display: inline-grid;
  place-items: center;
  font-size: 17px;
  cursor: pointer;
  transition: all 180ms ease;
}

.month-switch-lite:hover {
  color: #245ab8;
  background: rgba(47, 124, 246, 0.12);
}

.month-switch-lite:disabled {
  opacity: 0.45;
  cursor: wait;
}

.checkin-weekdays,
.checkin-days {
  margin-top: 10px;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
}

.checkin-days-skeleton .skeleton {
  background: linear-gradient(100deg, #eef4ff 30%, #f7faff 50%, #eef4ff 70%);
}

.checkin-weekdays span {
  text-align: center;
  color: #6f809b;
  font-size: 12px;
  font-weight: 700;
}

.checkin-day {
  height: 44px;
  border-radius: 12px;
  border: 1px solid #e4edf9;
  background: linear-gradient(155deg, #fbfdff, #f2f7ff);
  color: #3a4f79;
  position: relative;
  display: inline-grid;
  place-items: center;
  transition: all 180ms ease;
}

.checkin-day:not(.muted):hover {
  border-color: #8fb5f6;
  transform: translateY(-1px);
  box-shadow: 0 8px 16px rgba(46, 118, 238, 0.18);
}

.checkin-day.muted {
  opacity: 0.45;
}

.checkin-day.today {
  border-color: #70a1f7;
  box-shadow:
    inset 0 0 0 1px rgba(47, 124, 246, 0.18),
    0 0 0 3px rgba(47, 124, 246, 0.12);
}

.checkin-day.signed {
  border-color: #89d2bb;
  background: linear-gradient(145deg, #effcf7, #f8fffc);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.92);
}

.day-num {
  font-size: 14px;
  font-weight: 700;
}

.day-vip-icon {
  position: absolute;
  right: 4px;
  top: 4px;
  font-size: 14px;
  color: #f2ad2f;
  filter: drop-shadow(0 0 4px rgba(242, 173, 47, 0.65));
  animation: vipSparkle 1.7s ease-in-out infinite;
}

.checkin-notice {
  margin: 12px 0 0;
  color: #2f7cf6;
  font-size: 13px;
  font-weight: 600;
}

.checkin-modal-actions {
  margin-top: 14px;
  display: flex;
  justify-content: flex-end;
}

.checkin-success-modal {
  width: min(92vw, 520px);
  border-radius: 24px;
  border: 1px solid #d9e8ff;
  background: linear-gradient(170deg, #ffffff 0%, #f4f9ff 56%, #eef6ff 100%);
  box-shadow:
    0 28px 56px rgba(38, 92, 177, 0.24),
    inset 0 1px 0 rgba(255, 255, 255, 0.85);
  padding: 24px 24px 20px;
  overflow: hidden;
  position: relative;
}

.checkin-success-glow {
  pointer-events: none;
  position: absolute;
  inset: -80px auto auto -60px;
  width: 240px;
  height: 240px;
  background: radial-gradient(circle, rgba(99, 176, 255, 0.34) 0%, rgba(99, 176, 255, 0) 68%);
}

.checkin-success-head {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

.checkin-success-icon {
  width: 54px;
  height: 54px;
  border-radius: 16px;
  flex-shrink: 0;
  display: inline-grid;
  place-items: center;
  font-size: 30px;
  color: #2f7cf6;
  background: linear-gradient(145deg, #e9f3ff, #dff0ff);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 12px 22px rgba(47, 124, 246, 0.22);
}

.checkin-success-head h3 {
  margin: 0;
  color: #16376f;
  font-size: 28px;
  font-weight: 820;
  letter-spacing: 0.02em;
}

.checkin-success-head p {
  margin: 8px 0 0;
  color: #4b6692;
  font-size: 15px;
  line-height: 1.6;
  font-weight: 600;
}

.checkin-success-badges {
  margin-top: 18px;
  display: grid;
  gap: 10px;
}

.checkin-success-badge {
  border-radius: 14px;
  border: 1px solid #d6e7ff;
  background: linear-gradient(145deg, #ffffff, #f3f8ff);
  color: #325991;
  height: 42px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  font-size: 14px;
  font-weight: 700;
}

.checkin-success-badge :deep(svg) {
  font-size: 19px;
  color: #3a8fff;
}

.checkin-success-actions {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

@keyframes vipSparkle {
  0%,
  100% {
    transform: scale(1);
    opacity: 0.92;
  }
  50% {
    transform: scale(1.16);
    opacity: 1;
  }
}

.stats-card {
  border-radius: 14px;
  border: 1px solid #e7edf8;
  background: #ffffff;
  box-shadow: 0 8px 22px rgba(36, 72, 142, 0.08);
  padding: 16px;
}


.stats-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.stats-head h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 760;
}

.stats-tabs {
  display: inline-flex;
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: #f3f7ff;
}

.stats-tabs button {
  height: 30px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #61718a;
  font-size: 13px;
  font-weight: 700;
  padding: 0 12px;
  cursor: pointer;
}

.stats-tabs button.active {
  background: #2f7cf6;
  color: #fff;
}

.stats-grid {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.stats-item {
  border: 1px solid #e7edf8;
  border-radius: 12px;
  background: #fbfdff;
  padding: 12px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.stats-item-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: inline-grid;
  place-items: center;
  background: #edf4ff;
  color: #2f7cf6;
  font-size: 20px;
}

.stats-item-body p {
  margin: 0;
  color: #74849c;
  font-size: 12px;
}

.stats-item-body strong {
  display: block;
  margin-top: 4px;
  color: #1f3f78;
  font-size: 16px;
}

.recent-card {
  border-radius: 14px;
  border: 1px solid #e7edf8;
  background: #ffffff;
  box-shadow: 0 8px 22px rgba(36, 72, 142, 0.08);
  padding: 16px;
}

.recent-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.recent-head h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 760;
}

.recent-grid {
  margin-top: 10px;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  align-items: stretch;
}

.mine-course-card {
  position: relative;
  overflow: hidden;
  border-radius: 16px;
  background: color-mix(in srgb, var(--color-base-100) 88%, var(--color-base-200));
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease;
  box-shadow:
    0 1px 2px rgba(20, 42, 84, 0.06),
    0 8px 18px rgba(20, 42, 84, 0.06);
}

.mine-course-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 16px 34px color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.course-cover {
  aspect-ratio: 16 / 8.65;
  overflow: hidden;
  border-radius: 16px 16px 0 0;
}

.course-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.fallback-cover {
  display: grid;
  height: 100%;
  place-items: center;
  color: var(--color-primary);
  font-weight: 800;
}

.fallback-cover svg {
  font-size: 42px;
}

.course-body {
  padding: 16px 18px 20px;
}

.course-body h2 {
  min-width: 0;
  color: var(--color-base-content);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.32;
  letter-spacing: -0.2px;
}

.course-card-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: color-mix(in srgb, var(--color-base-content) 48%, transparent);
  font-size: 13px;
  font-weight: 600;
}

.course-study-line {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
  color: color-mix(in srgb, var(--color-base-content) 58%, transparent);
}

.course-study-line span:first-child {
  color: color-mix(in srgb, var(--color-base-content) 88%, transparent);
  font-weight: 700;
}

.course-study-line i {
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--color-base-content) 22%, transparent);
}

.course-divider {
  height: 1px;
  margin: 14px 0 16px;
  background: color-mix(in srgb, var(--color-base-content) 8%, transparent);
}

.course-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.recent-empty {
  margin-top: 12px;
  border: 1px dashed #d7e2f4;
  border-radius: 10px;
  background: #f8fbff;
  color: #6d7f99;
  font-size: 13px;
  text-align: center;
  padding: 18px 12px;
}

:global(:root[data-theme='dark'] .user-card) {
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: var(--color-base-100);
}

:global(:root[data-theme='dark'] .stats-card) {
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: var(--color-base-100);
}

:global(:root[data-theme='dark'] .stats-head h3) {
  color: color-mix(in srgb, var(--color-base-content) 92%, transparent);
}

:global(:root[data-theme='dark'] .stats-tabs) {
  background: color-mix(in srgb, var(--color-base-100) 58%, var(--color-base-200) 42%);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-base-content) 12%, transparent);
}

:global(:root[data-theme='dark'] .stats-tabs button) {
  color: color-mix(in srgb, var(--color-base-content) 68%, transparent);
}

:global(:root[data-theme='dark'] .stats-tabs button:hover) {
  background: color-mix(in srgb, var(--color-base-content) 10%, transparent);
  color: color-mix(in srgb, var(--color-base-content) 88%, transparent);
}

:global(:root[data-theme='dark'] .stats-tabs button.active) {
  background: color-mix(in srgb, var(--color-primary) 78%, #2f7cf6);
  color: #f8fbff;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.14),
    0 6px 14px rgba(0, 0, 0, 0.32);
}

:global(:root[data-theme='dark'] .stats-item) {
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 72%, var(--color-base-200) 28%);
}

:global(:root[data-theme='dark'] .stats-item-icon) {
  background: color-mix(in srgb, var(--color-primary) 18%, var(--color-base-200));
  color: color-mix(in srgb, var(--color-primary) 82%, #eef6ff);
}

:global(:root[data-theme='dark'] .stats-item-body p) {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark'] .stats-item-body strong) {
  color: color-mix(in srgb, var(--color-base-content) 92%, transparent);
}

:global(:root[data-theme='dark'] .recent-card) {
  border-color: color-mix(in srgb, var(--color-base-content) 14%, transparent);
  background: var(--color-base-100);
}

:global(:root[data-theme='dark'] .mine-course-card) {
  background: color-mix(in srgb, var(--color-base-100) 45%, #263a58 55%);
  box-shadow:
    0 1px 2px rgba(5, 10, 18, 0.35),
    0 10px 22px rgba(5, 10, 18, 0.28);
}

:global(:root[data-theme='dark'] .quota-label) {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark'] .quota-value) {
  color: color-mix(in srgb, var(--color-base-content) 92%, transparent);
}


:global(:root[data-theme='dark'] .quote-label) {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark'] .quote-text) {
  color: color-mix(in srgb, var(--color-base-content) 88%, transparent);
}

:global(:root[data-theme='dark'] .quote-icon) {
  background: color-mix(in srgb, #52d3aa 24%, var(--color-base-200));
  color: #98efd0;
}

:global(:root[data-theme='dark'] .quota-icon) {
  background: color-mix(in srgb, var(--color-primary) 18%, var(--color-base-200));
  color: color-mix(in srgb, var(--color-primary) 82%, #fff);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.12),
    0 8px 18px rgba(0, 0, 0, 0.3);
}

:global(:root[data-theme='dark'] .checkin-btn) {
  background: linear-gradient(
    135deg,
    color-mix(in srgb, var(--color-primary) 72%, #7ec6ff),
    color-mix(in srgb, var(--color-primary) 88%, #000)
  );
  border-color: color-mix(in srgb, var(--color-primary) 88%, #000);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.2),
    0 12px 24px rgba(0, 0, 0, 0.35);
}

:global(:root[data-theme='dark'] .checkin-btn.is-vip-signed) {
  border-color: color-mix(in srgb, #f7c96a 68%, transparent);
  background: linear-gradient(
    135deg,
    color-mix(in srgb, #ffe39f 72%, #2b210f),
    color-mix(in srgb, #ffc95c 78%, #2b210f),
    color-mix(in srgb, #f3a533 82%, #20160a)
  );
  color: #ffe7ba;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.22),
    0 14px 28px rgba(0, 0, 0, 0.4);
}

:global(:root[data-theme='dark'] .checkin-modal) {
  border-color: color-mix(in srgb, var(--color-primary) 20%, transparent);
  background:
    radial-gradient(circle at 86% 8%, color-mix(in srgb, var(--color-primary) 20%, transparent), transparent 30%),
    radial-gradient(circle at 12% 92%, rgba(45, 201, 148, 0.18), transparent 28%),
    var(--color-base-100);
  box-shadow:
    0 24px 54px rgba(0, 0, 0, 0.45),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

:global(:root[data-theme='dark'] .checkin-modal-head) {
  border-bottom-color: color-mix(in srgb, var(--color-base-content) 18%, transparent);
}

:global(:root[data-theme='dark'] .checkin-modal-title-icon) {
  background: color-mix(in srgb, var(--color-primary) 28%, var(--color-base-200));
  color: color-mix(in srgb, var(--color-primary) 78%, #c9e2ff);
}

:global(:root[data-theme='dark'] .checkin-modal-head p) {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark'] .checkin-close-btn) {
  color: color-mix(in srgb, var(--color-base-content) 64%, transparent);
}

:global(:root[data-theme='dark'] .checkin-close-btn:hover) {
  color: color-mix(in srgb, var(--color-base-content) 94%, transparent);
  background: color-mix(in srgb, var(--color-primary) 24%, transparent);
}

:global(:root[data-theme='dark'] .month-switch-lite) {
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}

:global(:root[data-theme='dark'] .month-switch-lite:hover) {
  color: color-mix(in srgb, var(--color-primary) 88%, #fff);
  background: color-mix(in srgb, var(--color-primary) 22%, transparent);
}

:global(:root[data-theme='dark'] .checkin-days-skeleton .skeleton) {
  background: linear-gradient(
    100deg,
    color-mix(in srgb, var(--color-base-100) 85%, var(--color-base-200)) 30%,
    color-mix(in srgb, var(--color-base-200) 80%, var(--color-base-100)) 50%,
    color-mix(in srgb, var(--color-base-100) 85%, var(--color-base-200)) 70%
  );
}

:global(:root[data-theme='dark'] .checkin-weekdays span) {
  color: color-mix(in srgb, var(--color-base-content) 62%, transparent);
}

:global(:root[data-theme='dark'] .checkin-day) {
  border-color: color-mix(in srgb, var(--color-base-content) 16%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 80%, var(--color-base-200));
  color: color-mix(in srgb, var(--color-base-content) 88%, transparent);
}

:global(:root[data-theme='dark'] .checkin-day:not(.muted):hover) {
  border-color: color-mix(in srgb, var(--color-primary) 42%, transparent);
  box-shadow: 0 8px 16px rgba(0, 0, 0, 0.34);
}

:global(:root[data-theme='dark'] .checkin-day.today) {
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 40%, transparent),
    0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
}

:global(:root[data-theme='dark'] .checkin-day.signed) {
  border-color: color-mix(in srgb, #58d9b0 42%, transparent);
  background: color-mix(in srgb, #1d4f44 26%, var(--color-base-100));
}

:global(:root[data-theme='dark'] .checkin-success-modal) {
  border-color: color-mix(in srgb, var(--color-primary) 22%, transparent);
  background: linear-gradient(
    170deg,
    color-mix(in srgb, var(--color-base-100) 92%, #0f172a) 0%,
    color-mix(in srgb, var(--color-base-200) 90%, #0b1324) 100%
  );
  box-shadow:
    0 30px 56px rgba(0, 0, 0, 0.48),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

:global(:root[data-theme='dark'] .checkin-success-head h3) {
  color: color-mix(in srgb, var(--color-base-content) 96%, transparent);
}

:global(:root[data-theme='dark'] .checkin-success-head p) {
  color: color-mix(in srgb, var(--color-base-content) 72%, transparent);
}

:global(:root[data-theme='dark'] .checkin-success-icon) {
  background: color-mix(in srgb, var(--color-primary) 26%, var(--color-base-200));
  color: color-mix(in srgb, var(--color-primary) 84%, #e9f2ff);
}

:global(:root[data-theme='dark'] .checkin-success-badge) {
  border-color: color-mix(in srgb, var(--color-base-content) 16%, transparent);
  background: color-mix(in srgb, var(--color-base-100) 86%, var(--color-base-200));
  color: color-mix(in srgb, var(--color-base-content) 84%, transparent);
}

@media (prefers-reduced-motion: reduce) {
  .day-vip-icon {
    animation: none;
  }
  .month-switch-lite,
  .checkin-close-btn,
  .checkin-day {
    transition: none;
  }
}

:global(:root[data-theme='dark'] .tier-free) {
  border-color: color-mix(in srgb, #7ea6e8 45%, transparent);
  background: color-mix(in srgb, #7ea6e8 18%, var(--color-base-200));
  color: #b9cff6;
}

:global(:root[data-theme='dark'] .tier-vip) {
  border-color: color-mix(in srgb, #ffcf71 55%, transparent);
  background: color-mix(in srgb, #ffcf71 20%, var(--color-base-200));
  color: #ffd98f;
}

:global(:root[data-theme='dark'] .tier-permanent) {
  border-color: color-mix(in srgb, #ffbe58 62%, transparent);
  background: color-mix(in srgb, #ffbe58 24%, var(--color-base-200));
  color: #ffd58a;
}

@media (max-width: 760px) {
  .home-empty {
    min-height: auto;
  }

  .user-card {
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .quota-panel {
    justify-items: center;
    margin-left: 62px;
  }

  .stats-grid {
    grid-template-columns: 1fr 1fr;
  }

  .stats-head {
    flex-direction: column;
    align-items: flex-start;
  }

  .recent-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .recent-head {
    flex-direction: column;
    align-items: flex-start;
  }

}
</style>
