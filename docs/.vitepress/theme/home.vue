<script setup lang="ts">
import { withBase } from 'vitepress';

import CopyButton from './copy-button.vue';
import LogDemo from './log-demo.vue';

const command = 'npm install @suveshmoza/zlog';
const guides = [
    {
        title: 'The basics',
        icon: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
        links: [
            ['Getting started', 'getting-started'],
            ['Log levels', 'levels'],
            ['Child loggers', 'children'],
        ],
    },
    {
        title: 'Reporters',
        icon: 'm12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
        links: [
            ['Custom reporters', 'reporters'],
            ['Console routing', 'routing'],
            ['JSON output', 'json'],
        ],
    },
    {
        title: 'Command line',
        icon: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 5 3 3-3 3m6 0h4',
        links: [
            ['CLI logging', 'cli'],
            ['Terminal formatting', 'terminal'],
            ['Error formatting', 'errors'],
        ],
    },
] as const;
</script>

<template>
    <main class="z-home">
        <div class="hero">
            <svg
                class="traces"
                viewBox="0 0 1200 610"
                preserveAspectRatio="none"
                fill="none"
                aria-hidden="true"
            >
                <path
                    v-for="n in 25"
                    :key="n"
                    :d="`M0 ${510 + n * 9} C250 ${700 - n * 4} 290 ${340 + n * 6} 540 ${245 + n * 7} S920 ${200 + n * 8} 1200 ${-130 + n * 12}`"
                />
            </svg>
            <div class="hero-inner">
                <section class="intro">
                    <h1>A tiny logger for TypeScript.</h1>
                    <p>
                        zlog runs in Node.js, Bun, and browsers with zero
                        runtime dependencies.
                    </p>
                    <div class="actions">
                        <a
                            :href="withBase('/getting-started.html')"
                            class="primary"
                            >Get started
                            <svg
                                width="17"
                                height="17"
                                fill="none"
                                viewBox="0 0 20 20"
                                stroke="currentColor"
                                stroke-width="1.8"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                            >
                                <path d="M3 10h14m-6-6 6 6-6 6" />
                            </svg>
                        </a>
                        <a :href="withBase('/api.html')" class="secondary"
                            >API reference</a
                        >
                    </div>
                    <div class="install">
                        <span aria-hidden="true">$</span>
                        <code>{{ command }}</code>
                        <CopyButton
                            :text="command"
                            label="Copy npm install command"
                        />
                    </div>
                </section>
                <LogDemo />
            </div>
        </div>
        <nav class="guides" aria-label="Documentation by topic">
            <section v-for="group in guides" :key="group.title">
                <h2>
                    <svg
                        width="23"
                        height="23"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.7"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                    >
                        <path :d="group.icon" />
                    </svg>
                    {{ group.title }}
                </h2>
                <a
                    v-for="[name, page] in group.links"
                    :key="page"
                    :href="withBase('/' + page + '.html')"
                    >{{ name }}</a
                >
            </section>
        </nav>
    </main>
</template>
