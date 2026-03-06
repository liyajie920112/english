<script setup lang="ts">
import { computed, inject } from 'vue';
import { useField } from 'vee-validate';

interface VFormContext {
  isRequired: (name: string) => boolean;
}

interface SelectOption {
  label: string;
  value: string | number | null;
}

const props = withDefaults(
  defineProps<{
    name: string;
    label: string;
    placeholder?: string;
    options: SelectOption[];
    clearable?: boolean;
    required?: boolean;
  }>(),
  {
    placeholder: '请选择',
    clearable: false,
  },
);

const formContext = inject<VFormContext | null>('v-form-context', null);
if (!formContext) {
  throw new Error('VSelect must be used inside VForm');
}

const { value, errorMessage } = useField<string | number | null>(() => props.name);
const computedRequired = computed(() => props.required ?? formContext.isRequired(props.name));
</script>

<template>
  <el-form-item :label="label" :error="errorMessage" :required="computedRequired">
    <el-select
      v-model="value"
      :placeholder="placeholder"
      :clearable="clearable"
      class="v-select-control"
    >
      <el-option
        v-for="item in options"
        :key="`${item.value}`"
        :label="item.label"
        :value="item.value"
      />
    </el-select>
  </el-form-item>
</template>

<style scoped>
.v-select-control {
  width: 100%;
  min-width: 220px;
}
</style>
