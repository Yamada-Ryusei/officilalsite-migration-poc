/**
 * Notion連携スクリプト(Phase 4)
 *
 * Notion DBから Status=Published の記事を取得し、
 * src/content/{blog|news}/{id}.md として書き出す。
 *
 * 必須の環境変数:
 *   NOTION_TOKEN  - Notion Integration Token
 *   NOTION_DB_ID  - 対象データベースのID
 *
 * Notion DBのプロパティ構成(前提):
 *   Type         : select     ("blog" | "news")
 *   Title        : title
 *   PublishDate  : date
 *   Status       : select     ("Draft" | "Review" | "Published")
 *   Tags         : multi-select
 *   Excerpt      : rich_text  (任意)
 *   MetaTitle    : rich_text  (任意, SEO用)
 *   MetaDescription : rich_text (任意, SEO用)
 *
 * 承認フロー: Status=Published以外(Draft/Review)の記事は一切出力しない。
 * これにより定期実行(cron)しても未承認記事が公開される事故を防ぐ。
 */

import { Client } from "@notionhq/client";
import { NotionToMarkdown } from "notion-to-md";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ROOT = path.resolve(__dirname, "..");
const CONTENT_DIR = path.join(SITE_ROOT, "src", "content");
const IMAGES_DIR = path.join(SITE_ROOT, "public", "images", "notion");
const COUNTER_FILE = path.join(__dirname, "notion-id-counter.json");
const ID_MAP_FILE = path.join(__dirname, "notion-id-map.json");

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const NOTION_DB_ID = process.env.NOTION_DB_ID;

if (!NOTION_TOKEN || !NOTION_DB_ID) {
  console.error("環境変数 NOTION_TOKEN / NOTION_DB_ID が設定されていません。");
  console.error("例: NOTION_TOKEN=secret_xxx NOTION_DB_ID=xxxx npm run sync-notion");
  process.exit(1);
}

const notion = new Client({ auth: NOTION_TOKEN });
const n2m = new NotionToMarkdown({ notionClient: notion });

type IdMap = Record<string, number>;

function loadJson<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

function nextId(counter: { lastId: number }): number {
  counter.lastId += 1;
  return counter.lastId;
}

async function downloadImage(url: string, destPath: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`画像ダウンロード失敗: ${url} (${res.status})`);
  mkdirSync(path.dirname(destPath), { recursive: true });
  const buffer = Buffer.from(await res.arrayBuffer());
  writeFileSync(destPath, buffer);
}

/**
 * Notionの画像URLは一時署名付きで数時間で失効するため、
 * ビルド時に必ずダウンロードしてpublic配下に永続化する。
 */
async function localizeImages(markdown: string, postId: number): Promise<string> {
  const imageRegex = /!\[([^\]]*)\]\((https:\/\/[^)]+)\)/g;
  let result = markdown;
  let index = 0;
  const matches = Array.from(markdown.matchAll(imageRegex));

  for (const match of matches) {
    const [fullMatch, alt, url] = match;
    index += 1;
    const ext = guessExtension(url);
    const fileName = `${postId}-${index}${ext}`;
    const destPath = path.join(IMAGES_DIR, fileName);
    const publicPath = `/images/notion/${fileName}`;

    try {
      await downloadImage(url, destPath);
      result = result.replace(fullMatch, `![${alt}](${publicPath})`);
    } catch (err) {
      console.error(`  画像の永続化に失敗(スキップ): ${url}`, err);
    }
  }
  return result;
}

function guessExtension(url: string): string {
  const match = url.match(/\.(png|jpe?g|gif|webp|svg)(\?|$)/i);
  return match ? `.${match[1].toLowerCase()}` : ".png";
}

function getPlainText(richText: any[]): string {
  return (richText ?? []).map((t: any) => t.plain_text).join("");
}

function escapeYaml(value: string): string {
  return value.replace(/"/g, '\\"');
}

async function main() {
  console.log("Notion DBから記事を取得します...");

  const response = await notion.databases.query({
    database_id: NOTION_DB_ID!,
    filter: {
      property: "Status",
      select: { equals: "Published" },
    },
  });

  console.log(`Published記事: ${response.results.length}件`);

  const counter = loadJson(COUNTER_FILE, { lastId: 0 });
  const idMap = loadJson<IdMap>(ID_MAP_FILE, {});

  let created = 0;
  let updated = 0;

  for (const page of response.results as any[]) {
    const props = page.properties;
    const type = props.Type?.select?.name === "news" ? "news" : "blog";
    const title = getPlainText(props.Title?.title ?? []);
    const pubDate = props.PublishDate?.date?.start ?? new Date().toISOString().slice(0, 10);
    const tags = (props.Tags?.multi_select ?? []).map((t: any) => t.name);
    const excerpt = getPlainText(props.Excerpt?.rich_text ?? []);
    const metaTitle = getPlainText(props.MetaTitle?.rich_text ?? []);
    const metaDescription = getPlainText(props.MetaDescription?.rich_text ?? []);

    // 同じNotionページは常に同じ数値IDを使う(再実行での採番ズレを防ぐ)
    let postId = idMap[page.id];
    if (!postId) {
      postId = nextId(counter);
      idMap[page.id] = postId;
      created += 1;
    } else {
      updated += 1;
    }

    const mdBlocks = await n2m.pageToMarkdown(page.id);
    const { parent: rawMarkdown } = n2m.toMarkdownString(mdBlocks);
    const markdown = await localizeImages(rawMarkdown, postId);

    const frontmatter = [
      "---",
      `id: ${postId}`,
      `title: "${escapeYaml(title)}"`,
      `pubDate: ${pubDate}`,
      `excerpt: "${escapeYaml(excerpt || title)}"`,
      `tags: [${tags.map((t: string) => `"${escapeYaml(t)}"`).join(", ")}]`,
      metaTitle ? `metaTitle: "${escapeYaml(metaTitle)}"` : null,
      metaDescription ? `metaDescription: "${escapeYaml(metaDescription)}"` : null,
      "---",
      "",
    ]
      .filter((line) => line !== null)
      .join("\n");

    const outDir = path.join(CONTENT_DIR, type);
    mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `${postId}.md`);
    writeFileSync(outPath, frontmatter + markdown);

    console.log(`  [${type}] ${postId}.md <- "${title}"`);
  }

  writeFileSync(COUNTER_FILE, JSON.stringify(counter, null, 2));
  writeFileSync(ID_MAP_FILE, JSON.stringify(idMap, null, 2));

  console.log(`完了: 新規${created}件 / 更新${updated}件`);
}

main().catch((err) => {
  console.error("sync-notion failed:", err);
  process.exit(1);
});
