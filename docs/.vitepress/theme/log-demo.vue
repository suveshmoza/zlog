<script setup lang="ts">
import { computed, ref } from 'vue';

import { levelDefaults } from '../../../src/console-reporter';
import { createLogger, type LogThreshold } from '../../../src/index';
import CopyButton from './copy-button.vue';

const level = ref<LogThreshold>('info');
const calls = [
    ['debug', 'Loading configuration'],
    ['info', 'Starting server'],
    ['warn', 'Port 3000 is in use'],
    ['success', 'Listening on port 3001'],
] as const;

const source = computed(() =>
    [
        "import { createLogger } from '@suveshmoza/zlog';",
        '',
        `const log = createLogger({ level: '${level.value}' });`,
        '',
        ...calls.map(([method, text]) => `log.${method}('${text}');`),
    ].join('\n'),
);

// Run the same messages through zlog without writing to the reader's console.
const output = computed(() => {
    const lines: { method: string; icon: string; message: string }[] = [];
    const log = createLogger({
        level: level.value,
        reporters: [
            ({ level: method, args }) => {
                lines.push({
                    method,
                    icon: levelDefaults[method][1],
                    message: String(args[0]),
                });
            },
        ],
    });
    for (const [method, text] of calls) {
        log[method](text);
    }
    return lines;
});
</script>

<template>
    <section class="log-demo" aria-label="Interactive logging example">
        <div class="demo-bar">
            <span class="file-name"><b aria-hidden="true">TS</b>server.ts</span>
            <CopyButton :text="source" label="Copy TypeScript example" />
        </div>
        <div
            class="source"
            tabindex="0"
            role="region"
            aria-label="TypeScript source"
        >
            <pre><code><span class="row"><span class="kw">import</span> { createLogger } <span class="kw">from</span> <span class="str">'@suveshmoza/zlog'</span>;</span>
<span class="row"></span>
<span class="row"><span class="kw">const</span> log = <span class="fn">createLogger</span>({ <span class="options">level: <span class="str">'{{ level }}'</span></span> });</span>
<span class="row"></span>
<span v-for="([method, text]) of calls" :key="method" class="row">log.<span class="fn">{{ method }}</span>(<span class="str">'{{ text }}'</span>);</span></code></pre>
        </div>
        <div class="demo-bar output-bar">
            <span class="output-title">
                <svg
                    width="16"
                    height="16"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.7"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                >
                    <path d="m3 5 5 5-5 5m7 0h7" />
                </svg>
                Output
            </span>
            <label
                >Log level
                <select v-model="level">
                    <option
                        v-for="name of [
                            'debug',
                            'info',
                            'warn',
                            'error',
                            'silent',
                        ]"
                        :key="name"
                    >
                        {{ name }}
                    </option>
                </select>
                <svg
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    aria-hidden="true"
                >
                    <path d="m2 4 4 4 4-4" />
                </svg>
            </label>
        </div>
        <div aria-live="polite" aria-atomic="true" class="demo-output">
            <div v-for="line of output" :key="line.method">
                <span :class="line.method">{{ line.icon }}&#xfe0e;</span
                >{{ line.message }}
            </div>
            <span v-if="!output.length" class="muted"
                >No messages at this level.</span
            >
        </div>
    </section>
</template>
