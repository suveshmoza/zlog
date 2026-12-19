<script setup lang="ts">
import { withBase } from 'vitepress';
import DefaultTheme from 'vitepress/theme';

import { version } from '../../../package.json';
</script>

<template>
    <DefaultTheme.Layout>
        <template #sidebar-nav-before>
            <a
                class="version-link"
                :href="withBase('/getting-started.html#versions')"
            >
                <svg
                    width="16"
                    height="16"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    aria-hidden="true"
                >
                    <circle cx="5" cy="15" r="2" />
                    <circle cx="15" cy="5" r="2" />
                    <path d="M5 2v11m10-6c0 5-4 6-8 8" />
                </svg>
                main <span>v{{ version }}</span>
            </a>
        </template>
    </DefaultTheme.Layout>
</template>
