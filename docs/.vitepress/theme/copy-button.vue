<script setup lang="ts">
import { ref } from 'vue';

const props = defineProps<{ text: string; label: string }>();
const status = ref('');

async function copy() {
    try {
        await navigator.clipboard.writeText(props.text);
        status.value = 'Copied';
    } catch {
        status.value = 'Select the text to copy';
    }
}
</script>

<template>
    <button
        type="button"
        :aria-label="label"
        class="copy-button"
        :title="label"
        @click="copy"
        @blur="status = ''"
        @mouseleave="status = ''"
    >
        <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linejoin="round"
            stroke-linecap="round"
            aria-hidden="true"
        >
            <path v-if="status === 'Copied'" d="m4 12 5 5L20 6" />
            <g v-else>
                <rect x="8" y="8" width="13" height="13" rx="2" />
                <path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2" />
            </g>
        </svg>
        <span aria-live="polite">{{ status }}</span>
    </button>
</template>
