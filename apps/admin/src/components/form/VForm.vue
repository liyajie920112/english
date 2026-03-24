<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod';
import { useForm } from 'vee-validate';
import { computed, provide, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    schema: unknown;
    initialValues?: Record<string, unknown>;
    labelPosition?: 'left' | 'right' | 'top';
  }>(),
  {
    initialValues: () => ({}),
    labelPosition: 'top',
  },
);

const form = useForm({
  validationSchema: computed(() => toTypedSchema(props.schema as never)),
  initialValues: props.initialValues,
  keepValuesOnUnmount: true,
});

watch(
  () => props.initialValues,
  (values) => {
    form.resetForm({ values });
  },
  { deep: true },
);

const requiredMap = computed<Record<string, boolean>>(() => {
  const schemaObj = props.schema as any;
  const shape = schemaObj?.shape || schemaObj?._def?.shape;
  const resolvedShape = typeof shape === 'function' ? shape() : shape;
  if (!resolvedShape || typeof resolvedShape !== 'object') return {};

  return Object.keys(resolvedShape).reduce<Record<string, boolean>>((acc, key) => {
    const fieldSchema = resolvedShape[key];
    const isOptional =
      fieldSchema && typeof fieldSchema.isOptional === 'function'
        ? fieldSchema.isOptional()
        : false;
    acc[key] = !isOptional;
    return acc;
  }, {});
});

provide('v-form-context', {
  ...form,
  isRequired: (name: string) => !!requiredMap.value[name],
});

async function submit<T extends Record<string, unknown> = Record<string, unknown>>() {
  const result = await form.validate();
  if (!result.valid) {
    throw new Error('FORM_INVALID');
  }
  return form.values as T;
}

function reset(values?: Record<string, unknown>) {
  form.resetForm({ values });
}

function setValues(values: Record<string, unknown>) {
  form.setValues(values);
}

function setFieldValue(name: string, value: unknown) {
  form.setFieldValue(name, value);
}

defineExpose({
  submit,
  reset,
  setValues,
  setFieldValue,
  values: form.values,
  errors: form.errors,
});
</script>

<template>
  <el-form :label-position="labelPosition">
    <slot />
  </el-form>
</template>
