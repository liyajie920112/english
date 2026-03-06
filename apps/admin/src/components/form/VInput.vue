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
    placeholder?: string;
    type?: 'text' | 'textarea' | 'password';
    rows?: number;
    required?: boolean;
  }>(),
  {
    placeholder: '',
    type: 'text',
    rows: 3,
  },
);

const formContext = inject<VFormContext | null>('v-form-context', null);
if (!formContext) {
  throw new Error('VInput must be used inside VForm');
}

const { value, errorMessage } = useField<string>(() => props.name);
const computedRequired = computed(() => props.required ?? formContext.isRequired(props.name));
</script>

<template>
  <el-form-item :label="label" :error="errorMessage" :required="computedRequired">
    <el-input
      v-if="type !== 'textarea'"
      v-model="value"
      :type="type"
      :placeholder="placeholder"
    />
    <el-input
      v-else
      v-model="value"
      type="textarea"
      :rows="rows"
      :placeholder="placeholder"
    />
  </el-form-item>
</template>
