<script setup lang="ts">
import { computed, inject } from 'vue';
import { useField } from 'vee-validate';

interface VFormContext {
  isRequired: (name: string) => boolean;
}

const props = withDefaults(
  defineProps<{
    name: string;
    label: string;
    min?: number;
    max?: number;
    step?: number;
    required?: boolean;
  }>(),
  {
    min: Number.MIN_SAFE_INTEGER,
    max: Number.MAX_SAFE_INTEGER,
    step: 1,
  },
);

const formContext = inject<VFormContext | null>('v-form-context', null);
if (!formContext) {
  throw new Error('VNumber must be used inside VForm');
}

const { value, errorMessage } = useField<number | undefined>(() => props.name);
const computedRequired = computed(() => props.required ?? formContext.isRequired(props.name));
</script>

<template>
  <el-form-item :label="label" :error="errorMessage" :required="computedRequired">
    <el-input-number v-model="value" :min="min" :max="max" :step="step" />
  </el-form-item>
</template>
