import { ref, type Ref } from 'vue';

type UsePracticeUiStateOptions = {
  audioUnlocked: Ref<boolean>;
  summaryVisible: Ref<boolean>;
  pageInactivePaused: Ref<boolean>;
  pauseAudio: () => void;
  restoreTypingFocus: () => void;
};

export function usePracticeUiState(options: UsePracticeUiStateOptions) {
  const answerPreviewVisible = ref(false);
  const exitPromptVisible = ref(false);
  const pausePromptVisible = ref(false);
  const settingsVisible = ref(false);
  const resetPromptVisible = ref(false);
  const sentenceFeedbackVisible = ref(false);
  const modeSwitchPromptVisible = ref(false);
  const learningContentVisible = ref(false);
  const feedbackAckVisible = ref(false);

  function openExitPrompt() {
    options.pauseAudio();
    exitPromptVisible.value = true;
  }

  function closeExitPrompt() {
    exitPromptVisible.value = false;
    options.restoreTypingFocus();
  }

  function openPausePrompt() {
    if (!options.audioUnlocked.value || options.summaryVisible.value || pausePromptVisible.value) return;
    options.pauseAudio();
    pausePromptVisible.value = true;
  }

  function closePausePrompt() {
    pausePromptVisible.value = false;
    options.restoreTypingFocus();
  }

  function openResetPrompt() {
    options.pauseAudio();
    resetPromptVisible.value = true;
  }

  function closeResetPrompt() {
    resetPromptVisible.value = false;
    options.restoreTypingFocus();
  }

  function openSentenceFeedback() {
    sentenceFeedbackVisible.value = true;
  }

  function closeSentenceFeedback() {
    sentenceFeedbackVisible.value = false;
    options.restoreTypingFocus();
  }

  function closeFeedbackAck() {
    feedbackAckVisible.value = false;
    options.restoreTypingFocus();
  }

  function toggleSettingsMenu() {
    settingsVisible.value = !settingsVisible.value;
    if (!settingsVisible.value) {
      options.restoreTypingFocus();
    }
  }

  function closeSettingsMenu() {
    if (!settingsVisible.value) return;
    settingsVisible.value = false;
    options.restoreTypingFocus();
  }

  function openLearningContent() {
    learningContentVisible.value = true;
  }

  function handlePageInactive() {
    if (document.visibilityState === 'hidden' || !document.hasFocus()) {
      if (!options.audioUnlocked.value || options.summaryVisible.value) return;
      options.pauseAudio();
      options.pageInactivePaused.value = true;
      return;
    }
    options.pageInactivePaused.value = false;
  }

  function handlePageActive() {
    if (document.visibilityState === 'hidden') return;
    options.pageInactivePaused.value = false;
    options.restoreTypingFocus();
  }

  function onGlobalPointerdown(event: PointerEvent) {
    if (options.summaryVisible.value || !options.audioUnlocked.value) return;

    const target = event.target as HTMLElement | null;
    const settingsToggle = target?.closest('[data-practice-settings-toggle="true"]');
    const settingsPanel = target?.closest('.practice-settings-menu');
    if (settingsVisible.value && !settingsToggle && !settingsPanel) {
      settingsVisible.value = false;
    }
    const answerPreviewToggle = target?.closest('[data-answer-preview-toggle="true"]');
    const answerPreviewPanel = target?.closest('.answer-preview-float');
    if (answerPreviewVisible.value && !answerPreviewToggle && !answerPreviewPanel) {
      answerPreviewVisible.value = false;
    }
    const interactive = target?.closest('button, a, input, textarea, select, [role="button"]');
    if (!interactive) {
      options.restoreTypingFocus();
    }
  }

  return {
    answerPreviewVisible,
    exitPromptVisible,
    pausePromptVisible,
    settingsVisible,
    resetPromptVisible,
    sentenceFeedbackVisible,
    modeSwitchPromptVisible,
    learningContentVisible,
    feedbackAckVisible,
    openExitPrompt,
    closeExitPrompt,
    openPausePrompt,
    closePausePrompt,
    openResetPrompt,
    closeResetPrompt,
    openSentenceFeedback,
    closeSentenceFeedback,
    closeFeedbackAck,
    toggleSettingsMenu,
    closeSettingsMenu,
    openLearningContent,
    handlePageInactive,
    handlePageActive,
    onGlobalPointerdown,
  };
}
