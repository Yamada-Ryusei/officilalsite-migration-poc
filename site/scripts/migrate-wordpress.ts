/**
 * WordPress WXRエクスポート移行スクリプト(Phase 3, PoC版)
 *
 * 入力: _wxr-export/*.xml (リポジトリ外、ユーザーが手動配置)
 * 出力: src/content/{blog|news}/{id}.md
 *
 * 【セキュリティ上の絶対条件】
 * - wp:status が "publish" 以外の投稿(draft/private/pending/trash)は一切処理しない。
 * - 本番WordPressへは画像の読み取りダウンロードのみ行い、書き込みは一切行わない。
 * - PoCでは全件ではなくサンプル(画像あり/なし、blog/news両方を含む)のみを対象にする。
 */

import { XMLParser } from "fast-xml-parser";
import TurndownService from "turndown";
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, "..");
const WXR_DIR = path.resolve(SITE_ROOT, "..", "_wxr-export");
const CONTENT_DIR = path.join(SITE_ROOT, "src", "content");
const IMAGES_DIR = path.join(SITE_ROOT, "public", "images", "wp-migrated");

// PoCで実際に移行するサンプル記事数の上限(blog/news合計)
const SAMPLE_LIMIT = 16;

const turndown = new TurndownService({ headingStyle: "atx" });

function findWxrFile(): string {
  if (!existsSync(WXR_DIR)) {
    throw new Error(`WXRファイル置き場が見つかりません: ${WXR_DIR}`);
  }
  const xmlFile = readdirSync(WXR_DIR).find((f) => f.endsWith(".xml"));
  if (!xmlFile) throw new Error(`${WXR_DIR} に .xml ファイルが見つかりません`);
  return path.join(WXR_DIR, xmlFile);
}

function asArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function guessExtension(url: string): string {
  const match = url.match(/\.(png|jpe?g|gif|webp|svg)(\?|$)/i);
  return match ? `.${match[1].toLowerCase()}` : ".jpg";
}

/**
 * www.cloudcentric.co.jp の wp-content/uploads は404になる(メディアが
 * media.cloudcentric.co.jp = S3 にオフロードされているため、本文中の古いURLのまま)。
 * まず元URLを試し、404ならmedia.サブドメインにフォールバックする。
 */
function withMediaFallbackUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname === "www.cloudcentric.co.jp" || u.hostname === "cloudcentric.co.jp") {
      u.hostname = "media.cloudcentric.co.jp";
      return u.toString();
    }
  } catch {
    // ignore
  }
  return null;
}

async function downloadImage(url: string, destPath: string): Promise<boolean> {
  try {
    let res = await fetch(url);
    if (!res.ok) {
      const fallbackUrl = withMediaFallbackUrl(url);
      if (fallbackUrl) {
        console.warn(`    ${res.status}のためmedia.サブドメインで再試行: ${fallbackUrl}`);
        res = await fetch(fallbackUrl);
      }
    }
    if (!res.ok) {
      console.warn(`    画像取得失敗(${res.status}): ${url}`);
      return false;
    }
    mkdirSync(path.dirname(destPath), { recursive: true });
    const buffer = Buffer.from(await res.arrayBuffer());
    writeFileSync(destPath, buffer);
    return true;
  } catch (err) {
    console.warn(`    画像取得エラー: ${url}`, err);
    return false;
  }
}

function escapeYaml(value: string): string {
  return value.replace(/"/g, '\\"').replace(/\n/g, " ");
}

async function main() {
  const wxrPath = findWxrFile();
  console.log(`WXRファイルを読み込み: ${wxrPath}`);

  const xml = readFileSync(wxrPath, "utf-8");
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    parseTagValue: false,
  });
  const doc = parser.parse(xml);
  const items = asArray(doc.rss.channel.item);

  console.log(`item総数: ${items.length}`);

  // --- 添付ファイル(画像)のID→URLマップを構築 ---
  const attachmentUrlById = new Map<string, string>();
  for (const it of items) {
    if (it["wp:post_type"] === "attachment") {
      const id = String(it["wp:post_id"]);
      const url = it["wp:attachment_url"];
      if (url) attachmentUrlById.set(id, url);
    }
  }

  // --- セキュリティ条件: status=publish かつ blog/news のみ対象 ---
  const candidates = items.filter(
    (it: any) =>
      (it["wp:post_type"] === "blog" || it["wp:post_type"] === "news") &&
      it["wp:status"] === "publish"
  );
  console.log(`公開済み blog/news: ${candidates.length}件`);

  // --- PoCサンプル選定: blog/news両方、画像あり/なし両方を含むように先頭から抽出 ---
  const blogCandidates = candidates.filter((it: any) => it["wp:post_type"] === "blog");
  const newsCandidates = candidates.filter((it: any) => it["wp:post_type"] === "news");
  const sample = [...blogCandidates.slice(0, SAMPLE_LIMIT - 4), ...newsCandidates.slice(0, 4)];

  console.log(`サンプル移行対象: ${sample.length}件 (blog:${sample.filter((i: any) => i["wp:post_type"] === "blog").length} / news:${sample.filter((i: any) => i["wp:post_type"] === "news").length})`);

  let migratedCount = 0;

  for (const it of sample) {
    const type = it["wp:post_type"] as "blog" | "news";
    const postId = Number(it["wp:post_id"]);
    const title = String(it.title ?? "");
    const pubDateRaw = it["wp:post_date"] ?? it.pubDate;
    const pubDate = pubDateRaw ? new Date(pubDateRaw).toISOString().slice(0, 10) : "";
    const rawExcerpt = it["excerpt:encoded"];
    const htmlContent = String(it["content:encoded"] ?? "");

    const metas = asArray(it["wp:postmeta"]).reduce((acc: Record<string, string>, pm: any) => {
      acc[pm["wp:meta_key"]] = pm["wp:meta_value"];
      return acc;
    }, {});

    const categories = asArray(it.category);
    const tags = categories
      .filter((c: any) => c["@_domain"]?.includes("tags"))
      .map((c: any) => String(c["#text"] ?? c));
    const cats = categories
      .filter((c: any) => c["@_domain"]?.includes("categories"))
      .map((c: any) => String(c["#text"] ?? c));
    const allTags = [...cats, ...tags];

    // SEOPressのタイトルは %%post_title%% のような変数テンプレートになっていることが多い
    const seoTitleRaw = metas["_seopress_titles_title"];
    const metaTitle = seoTitleRaw && seoTitleRaw !== "%%post_title%%" ? seoTitleRaw : undefined;
    const metaDescription = metas["_seopress_titles_desc"] || undefined;

    console.log(`[${type}] id=${postId} "${title.slice(0, 30)}" を移行中...`);

    // --- アイキャッチ画像 ---
    let coverImage: string | undefined;
    const thumbId = metas["_thumbnail_id"];
    if (thumbId && attachmentUrlById.has(thumbId)) {
      const url = attachmentUrlById.get(thumbId)!;
      const fileName = `${postId}-cover${guessExtension(url)}`;
      const destPath = path.join(IMAGES_DIR, fileName);
      if (await downloadImage(url, destPath)) {
        coverImage = `/images/wp-migrated/${fileName}`;
      }
    }

    // --- 本文中の画像をダウンロードしてローカルパスに差し替え ---
    let processedHtml = htmlContent;
    const imgMatches = Array.from(htmlContent.matchAll(/<img[^>]+src="([^"]+)"[^>]*>/g));
    let imgIndex = 0;
    for (const m of imgMatches) {
      const url = m[1];
      imgIndex += 1;
      const fileName = `${postId}-${imgIndex}${guessExtension(url)}`;
      const destPath = path.join(IMAGES_DIR, fileName);
      if (await downloadImage(url, destPath)) {
        processedHtml = processedHtml.replace(url, `/images/wp-migrated/${fileName}`);
      }
    }

    const markdownBody = turndown.turndown(processedHtml);
    const excerpt = rawExcerpt ? turndown.turndown(rawExcerpt).trim() : title;

    const frontmatterLines = [
      "---",
      `id: ${postId}`,
      `title: "${escapeYaml(title)}"`,
      `pubDate: ${pubDate}`,
      `excerpt: "${escapeYaml(excerpt.slice(0, 120))}"`,
      `tags: [${allTags.map((t) => `"${escapeYaml(t)}"`).join(", ")}]`,
      coverImage ? `coverImage: "${coverImage}"` : null,
      metaTitle ? `metaTitle: "${escapeYaml(metaTitle)}"` : null,
      metaDescription ? `metaDescription: "${escapeYaml(metaDescription)}"` : null,
      "---",
      "",
    ].filter((l) => l !== null);

    const outDir = path.join(CONTENT_DIR, type);
    mkdirSync(outDir, { recursive: true });
    writeFileSync(path.join(outDir, `${postId}.md`), frontmatterLines.join("\n") + markdownBody + "\n");

    migratedCount += 1;
  }

  console.log(`完了: ${migratedCount}件を移行しました。`);
  console.log(`※ PoCサンプル移行のため、公開済み記事全体(${candidates.length}件)のうち一部のみを対象にしています。`);
}

main().catch((err) => {
  console.error("migrate-wordpress failed:", err);
  process.exit(1);
});
