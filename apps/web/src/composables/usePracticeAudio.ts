import { ref, type ComputedRef, type Ref } from 'vue';
import { resolveBrowserTtsPlaybackRate } from '../utils/ttsPlaybackRate';
import { getTtsAudioUrl } from './useTtsCache';

type TtsOptions = { voice: string; rate: number; volume: number };

type UsePracticeAudioOptions = {
  audioUnlocked: Ref<boolean>;
  currentAnswerText: ComputedRef<string>;
  ttsPlaybackOptions: ComputedRef<TtsOptions>;
  manualReplayCount: Ref<number>;
};

export function usePracticeAudio(options: UsePracticeAudioOptions) {
  const pageInactivePaused = ref(false);
  const typingFxPool: HTMLAudioElement[] = [];
  const errorFx = new Audio('/sounds/error.mp3');
  const rightFx = new Audio('/sounds/right.mp3');
  const finishFx = new Audio('/sounds/practice-finish.mp3');

  let audioPlayer: HTMLAudioElement | null = null;
  let currentTtsObjectUrl: string | null = null;
  let playRequestId = 0;

  function setupEffectAudio() {
    errorFx.preload = 'auto';
    rightFx.preload = 'auto';
    finishFx.preload = 'auto';
    errorFx.volume = 0.9;
    rightFx.volume = 0.9;
    finishFx.volume = 0.95;
    errorFx.load();
    rightFx.load();
    finishFx.load();
  }

  function waitForAudioEnd(audio: HTMLAudioElement) {
    return new Promise<void>((resolve) => {
      const cleanup = () => {
        audio.onended = null;
        audio.onerror = null;
        resolve();
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
    });
  }

  function revokeCurrentTtsObjectUrl() {
    if (!currentTtsObjectUrl) return;
    if (currentTtsObjectUrl.startsWith('blob:')) {
      URL.revokeObjectURL(currentTtsObjectUrl);
    }
    currentTtsObjectUrl = null;
  }

  function pauseAudio() {
    audioPlayer?.pause();
  }

  function resetAudioState(options?: { keepUnlocked?: boolean }) {
    playRequestId += 1;
    pauseAudio();
    audioPlayer = null;
    revokeCurrentTtsObjectUrl();
    if (!options?.keepUnlocked) {
      pageInactivePaused.value = false;
      // caller controls audioUnlocked lifecycle externally
    }
  }

  async function playSentence(optionsInput: { count?: number } = {}) {
    const count = Math.max(0, Math.min(3, Math.round(optionsInput.count ?? 1)));
    const answerText = options.currentAnswerText.value;
    if (!answerText || !options.audioUnlocked.value || count <= 0) return;
    const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
    const requestId = ++playRequestId;
    let audioUrl: string;
    try {
      audioUrl = await getTtsAudioUrl(apiBase, answerText, {
        provider: `t_${options.ttsPlaybackOptions.value.voice}`,
      });
    } catch {
      return;
    }
    if (!audioUrl) return;
    if (requestId !== playRequestId) {
      if (audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
      return;
    }

    for (let i = 0; i < count; i += 1) {
      if (requestId !== playRequestId) return;
      revokeCurrentTtsObjectUrl();
      currentTtsObjectUrl = audioUrl;
      pauseAudio();
      audioPlayer = new Audio(audioUrl);
      audioPlayer.preload = 'auto';
      audioPlayer.playbackRate = resolveBrowserTtsPlaybackRate(options.ttsPlaybackOptions.value.rate);
      audioPlayer.volume = Math.max(0, Math.min(1, (options.ttsPlaybackOptions.value.volume || 0) / 100));
      audioPlayer.pause();
      audioPlayer.currentTime = 0;
      const ended = waitForAudioEnd(audioPlayer);
      const played = await audioPlayer.play().then(() => true).catch(() => false);
      if (!played) return;
      await ended;
    }
  }

  function replaySentence() {
    options.manualReplayCount.value += 1;
    void playSentence();
  }

  function playKeyTapFx() {
    let player = typingFxPool.find((audio) => audio.paused || audio.ended);
    if (!player) {
      player = new Audio('/sounds/typing.mp3');
      player.preload = 'auto';
      player.volume = 0.55;
      typingFxPool.push(player);
    }
    player.currentTime = 0;
    void player.play().catch(() => undefined);
  }

  function playSuccessFx() {
    rightFx.currentTime = 0;
    void rightFx.play().catch(() => undefined);
  }

  function playErrorFx() {
    errorFx.currentTime = 0;
    void errorFx.play().catch(() => undefined);
  }

  function playFinishFx() {
    finishFx.currentTime = 0;
    void finishFx.play().catch(() => undefined);
  }

  function destroyAudio() {
    pauseAudio();
    audioPlayer = null;
    finishFx.pause();
    revokeCurrentTtsObjectUrl();
    typingFxPool.length = 0;
  }

  return {
    pageInactivePaused,
    setupEffectAudio,
    playSentence,
    replaySentence,
    playKeyTapFx,
    playSuccessFx,
    playErrorFx,
    playFinishFx,
    pauseAudio,
    resetAudioState,
    destroyAudio,
  };
}
