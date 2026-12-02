// @ts-check
import { defineConfig } from 'astro/config';
// import sitemap from '@astrojs/sitemap';
// TODO: @astrojs/sitemap(3.7.6)がAstro4系の内部APIと非互換でビルド時にエラーになるため一時的に無効化。
// バージョン調整（またはAstro5系への移行時に再有効化）で対応する。

// https://astro.build/config
export default defineConfig({
  // 本番ドメイン（URL構造をWordPress時代と完全一致させる前提）
  site: 'https://www.cloudcentric.co.jp',
  integrations: [],
});
