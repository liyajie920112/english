import { ABNORMAL_BEHAVIOR_TYPE, type AbnormalBehaviorType } from '@english/schemas';
import { reportAbnormalBehavior } from '../api/auth';
import { AUTH_TOKEN_KEY } from './useAuth';

type SignalName = 'size_gap' | 'debugger_drift' | 'console_getter';

type ActiveSignal = {
  name: SignalName;
  weight: number;
  expiresAt: number;
};

const SIGNAL_TTL_MS = 3200;
const SIZE_GAP_THRESHOLD = 160;
const DEBUGGER_DRIFT_THRESHOLD_MS = 120;
const CHECK_INTERVAL_MS = 350;
const DEBUGGER_PROBE_INTERVAL_MS = 1200;
const CONSOLE_PROBE_INTERVAL_MS = 1800;
const DEFAULT_SCORE_THRESHOLD = 3;
const DEFAULT_CONFIRM_MS = 2000;
const DEFAULT_REDIRECT_SECONDS = 5;

let started = false;
let terminated = false;
let aboveThresholdAt = 0;
const activeSignals = new Map<SignalName, ActiveSignal>();

function envNumber(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isGuardEnabled() {
  const raw = (import.meta.env.VITE_ABNORMAL_GUARD_ENABLED || '').trim().toLowerCase();
  if (!raw) return true;
  return raw === 'true' || raw === '1' || raw === 'yes';
}

function getScoreThreshold() {
  return Math.max(1, envNumber(import.meta.env.VITE_ABNORMAL_GUARD_SCORE_THRESHOLD, DEFAULT_SCORE_THRESHOLD));
}

function getConfirmMs() {
  return Math.max(500, envNumber(import.meta.env.VITE_ABNORMAL_GUARD_CONFIRM_MS, DEFAULT_CONFIRM_MS));
}

function getRedirectSeconds() {
  return Math.max(1, envNumber(import.meta.env.VITE_ABNORMAL_GUARD_REDIRECT_SECONDS, DEFAULT_REDIRECT_SECONDS));
}

function getToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(AUTH_TOKEN_KEY);
}

function addSignal(name: SignalName, weight: number) {
  const now = Date.now();
  const existing = activeSignals.get(name);
  if (existing) {
    existing.expiresAt = now + SIGNAL_TTL_MS;
    existing.weight = Math.max(existing.weight, weight);
    return;
  }
  activeSignals.set(name, { name, weight, expiresAt: now + SIGNAL_TTL_MS });
}

function cleanupSignals() {
  const now = Date.now();
  for (const [key, signal] of activeSignals.entries()) {
    if (signal.expiresAt <= now) {
      activeSignals.delete(key);
    }
  }
}

function scoreNow() {
  cleanupSignals();
  let score = 0;
  for (const signal of activeSignals.values()) {
    score += signal.weight;
  }
  return score;
}

function snapshotSignalNames() {
  cleanupSignals();
  return Array.from(activeSignals.values()).map((signal) => signal.name);
}

function showTerminateOverlay(redirectSeconds: number) {
  if (typeof document === 'undefined') return;

  const mask = document.createElement('div');
  mask.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:99999',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:rgba(6,12,24,0.62)',
    'backdrop-filter:blur(4px)',
  ].join(';');

  const card = document.createElement('div');
  card.style.cssText = [
    'width:min(460px,calc(100vw - 36px))',
    'border-radius:18px',
    'background:#fff',
    'padding:24px 22px 20px',
    'box-shadow:0 18px 48px rgba(0,0,0,.26)',
    'font-family:Inter,-apple-system,BlinkMacSystemFont,Segoe UI,PingFang SC,Helvetica Neue,Arial,sans-serif',
    'color:#172033',
  ].join(';');

  const title = document.createElement('div');
  title.textContent = '检测到异常行为，访问已终止';
  title.style.cssText = 'font-size:20px;font-weight:800;line-height:1.35;';

  const desc = document.createElement('div');
  desc.style.cssText = 'margin-top:8px;font-size:14px;color:#5e6a84;line-height:1.55;';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.style.cssText = [
    'margin-top:18px',
    'height:38px',
    'padding:0 14px',
    'border:none',
    'border-radius:10px',
    'background:#005bab',
    'color:#fff',
    'font-size:13px',
    'font-weight:700',
    'cursor:pointer',
    'min-width:132px',
  ].join(';');

  let countdown = redirectSeconds;
  const redirectToLogin = () => {
    const redirectPath = `${window.location.pathname}${window.location.search}`;
    const next = `/login?redirect=${encodeURIComponent(redirectPath)}`;
    window.location.replace(next);
  };

  const render = () => {
    desc.textContent = `系统将在 ${countdown}s 后跳转到登录页。`;
    btn.textContent = `立即跳转（${countdown}s）`;
  };

  render();
  btn.onclick = () => redirectToLogin();

  const timer = window.setInterval(() => {
    countdown -= 1;
    if (countdown <= 0) {
      window.clearInterval(timer);
      redirectToLogin();
      return;
    }
    render();
  }, 1000);

  card.appendChild(title);
  card.appendChild(desc);
  card.appendChild(btn);
  mask.appendChild(card);
  document.body.appendChild(mask);
}

async function terminateAccess(type: AbnormalBehaviorType, score: number, signals: string[]) {
  if (terminated) return;
  terminated = true;

  const token = getToken();
  if (token) {
    reportAbnormalBehavior({
      type,
      signals,
      score,
      detectedAt: new Date().toISOString(),
      clientFingerprint: [
        navigator.userAgent || 'na',
        navigator.language || 'na',
        String(screen.width || 0),
        String(screen.height || 0),
      ].join('|'),
    }).catch(() => undefined);
  }

  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(AUTH_TOKEN_KEY);
  }

  showTerminateOverlay(getRedirectSeconds());
}

function setupSizeGapProbe() {
  const probe = () => {
    const widthGap = Math.abs(window.outerWidth - window.innerWidth);
    const heightGap = Math.abs(window.outerHeight - window.innerHeight);
    if (widthGap >= SIZE_GAP_THRESHOLD || heightGap >= SIZE_GAP_THRESHOLD) {
      addSignal('size_gap', 2);
    }
  };
  window.addEventListener('resize', probe, { passive: true });
  window.setInterval(probe, 900);
}

function setupDebuggerProbe() {
  window.setInterval(() => {
    const start = performance.now();
    // eslint-disable-next-line no-debugger
    debugger;
    const duration = performance.now() - start;
    if (duration >= DEBUGGER_DRIFT_THRESHOLD_MS) {
      addSignal('debugger_drift', 2);
    }
  }, DEBUGGER_PROBE_INTERVAL_MS);
}

function setupConsoleProbe() {
  window.setInterval(() => {
    const marker = { _devtoolsProbe: true } as { _devtoolsProbe: boolean };
    Object.defineProperty(marker, 'id', {
      configurable: true,
      get() {
        addSignal('console_getter', 1);
        return 'probe';
      },
    });
    console.debug(marker);
  }, CONSOLE_PROBE_INTERVAL_MS);
}

function setupDecisionLoop() {
  const threshold = getScoreThreshold();
  const confirmMs = getConfirmMs();
  window.setInterval(() => {
    if (terminated) return;
    if (!getToken()) {
      aboveThresholdAt = 0;
      activeSignals.clear();
      return;
    }

    const score = scoreNow();
    if (score >= threshold) {
      if (!aboveThresholdAt) {
        aboveThresholdAt = Date.now();
        return;
      }
      if (Date.now() - aboveThresholdAt >= confirmMs) {
        void terminateAccess(ABNORMAL_BEHAVIOR_TYPE.DEVTOOLS, score, snapshotSignalNames());
      }
      return;
    }
    aboveThresholdAt = 0;
  }, CHECK_INTERVAL_MS);
}

export function initAbnormalBehaviorGuard() {
  if (typeof window === 'undefined') return;
  if (started) return;
  if (!isGuardEnabled()) return;
  started = true;

  setupSizeGapProbe();
  setupDebuggerProbe();
  setupConsoleProbe();
  setupDecisionLoop();
}
