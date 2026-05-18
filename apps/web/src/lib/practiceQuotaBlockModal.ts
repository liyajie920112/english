let activePracticeQuotaBlockModal = false;

export function showPracticeQuotaBlockModal(message?: string) {
  if (typeof window === 'undefined') return;
  if (activePracticeQuotaBlockModal) return;
  activePracticeQuotaBlockModal = true;

  const mask = document.createElement('div');
  mask.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:9998',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:rgba(6,12,24,.45)',
    'backdrop-filter:blur(2px)',
  ].join(';');

  const box = document.createElement('div');
  box.style.cssText = [
    'width:min(460px,calc(100vw - 32px))',
    'border-radius:16px',
    'background:#fff',
    'padding:22px 20px 18px',
    'box-shadow:0 18px 40px rgba(0,0,0,.2)',
    'font-family:Inter, -apple-system, BlinkMacSystemFont, Segoe UI, PingFang SC, Helvetica Neue, Arial, sans-serif',
    'color:#1f2937',
  ].join(';');

  const title = document.createElement('div');
  title.textContent = '今日练习时长已用尽';
  title.style.cssText = 'font-size:18px;font-weight:800;line-height:1.35;';

  const desc = document.createElement('div');
  desc.textContent = message || '今日练习时长已用尽，当前无法进入练习。';
  desc.style.cssText = 'margin-top:8px;font-size:14px;color:#6b7280;line-height:1.5;';

  const action = document.createElement('div');
  action.style.cssText = 'margin-top:16px;display:flex;justify-content:flex-end;';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = '知道了';
  btn.style.cssText = [
    'height:36px',
    'padding:0 14px',
    'border-radius:10px',
    'border:none',
    'background:#005bab',
    'color:#fff',
    'font-size:13px',
    'font-weight:700',
    'cursor:pointer',
  ].join(';');

  const close = () => {
    if (!activePracticeQuotaBlockModal) return;
    activePracticeQuotaBlockModal = false;
    try {
      mask.remove();
    } catch {
      // ignore
    }
  };

  btn.onclick = close;

  box.appendChild(title);
  box.appendChild(desc);
  action.appendChild(btn);
  box.appendChild(action);
  mask.appendChild(box);
  document.body.appendChild(mask);
}
