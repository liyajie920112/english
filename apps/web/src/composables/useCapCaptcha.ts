import { onBeforeUnmount, ref } from 'vue';

type CapModule = typeof import('@cap.js/widget');
type CapInstance = InstanceType<CapModule['default']>;

function resolveCapApiEndpoint() {
  return (import.meta.env.VITE_CAP_API_ENDPOINT || '').trim().replace(/\/$/, '');
}

function resolveCapErrorMessage(error: unknown) {
  const code = typeof error === 'object' && error ? String((error as { code?: string }).code || '').trim() : '';
  if (code === 'instr_timeout' || code === 'instr_blocked') {
    return '安全验证未完成，请重试';
  }
  if (code === 'network_error' || code === 'challenge_parse_error' || code === 'redeem_failed') {
    return '安全验证服务异常，请稍后再试';
  }

  const message = error instanceof Error ? error.message.trim() : '';
  if (message) return message;
  return '安全验证失败，请重试';
}

export function useCapCaptcha() {
  const capInstance = ref<CapInstance | null>(null);
  const capApiEndpoint = resolveCapApiEndpoint();

  async function getCapInstance() {
    if (capInstance.value) return capInstance.value;
    if (!capApiEndpoint) {
      throw new Error('短信安全验证未配置，请联系管理员');
    }

    const module = (await import('@cap.js/widget')) as CapModule;
    capInstance.value = new module.default({
      apiEndpoint: capApiEndpoint,
    });
    return capInstance.value;
  }

  async function solveCapToken() {
    try {
      const instance = await getCapInstance();
      const result = await instance.solve();
      if (!result?.success || !result.token) {
        throw new Error('安全验证未完成，请重试');
      }
      return result.token;
    } catch (error) {
      throw new Error(resolveCapErrorMessage(error));
    }
  }

  function resetCapCaptcha() {
    capInstance.value?.reset();
  }

  onBeforeUnmount(() => {
    resetCapCaptcha();
    capInstance.value?.widget.remove();
    capInstance.value = null;
  });

  return {
    solveCapToken,
    resetCapCaptcha,
  };
}
