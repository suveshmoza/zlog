import { defineConfig } from 'vitepress';

const repo = 'https://github.com/suveshmoza/zlog';
const base = process.env.DOCS_BASE || '/';

export default defineConfig({
    title: 'zlog',
    description:
        'A dependency-free TypeScript logger for Node.js, Bun and browsers.',
    lang: 'en-US',
    base,
    appearance: 'dark',
    head: [
        [
            'link',
            { rel: 'icon', href: base + 'bolt.svg', type: 'image/svg+xml' },
        ],
    ],
    themeConfig: {
        logo: { src: '/bolt.svg', alt: '' },
        nav: [
            {
                text: 'Guide',
                link: '/getting-started',
                activeMatch:
                    '^/(getting-started|levels|children|reporters|routing|json|cli|errors|terminal)',
            },
            { text: 'API reference', link: '/api' },
            { text: 'Examples', link: '/examples' },
            { text: 'Performance', link: '/performance' },
        ],
        socialLinks: [{ icon: 'github', link: repo }],
        search: { provider: 'local' },
        sidebar: [
            {
                text: 'Essentials',
                items: [
                    { text: 'Getting started', link: '/getting-started' },
                    { text: 'Log levels', link: '/levels' },
                    { text: 'Child loggers', link: '/children' },
                ],
            },
            {
                text: 'Output',
                items: [
                    { text: 'Reporters', link: '/reporters' },
                    { text: 'Console routing', link: '/routing' },
                    { text: 'JSON output', link: '/json' },
                    { text: 'Error formatting', link: '/errors' },
                ],
            },
            {
                text: 'Command line',
                items: [
                    { text: 'CLI logging', link: '/cli' },
                    { text: 'Terminal formatting', link: '/terminal' },
                ],
            },
            {
                text: 'Reference',
                items: [
                    { text: 'API reference', link: '/api' },
                    { text: 'Examples', link: '/examples' },
                    { text: 'Performance', link: '/performance' },
                ],
            },
        ],
        outline: [2, 3],
        editLink: {
            pattern: repo + '/edit/main/docs/:path',
            text: 'Edit this page on GitHub',
        },
        footer: {
            message: `Released under the <a href="${repo}/blob/main/LICENSE">MIT License</a>.`,
        },
    },
});
