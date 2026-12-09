import fs from 'fs';
import path from 'path';
import { blogPostsData } from '../src/data/blogs';

const SITE_URL = 'https://code-with-rahul.vercel.app';
const FEED_PATH = path.join(process.cwd(), 'public', 'feed.xml');
const MAX_DESCRIPTION_LENGTH = 200;

// Escape XML special characters for text nodes
function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case "'":
        return '&apos;';
      case '"':
        return '&quot;';
      default:
        return c;
    }
  });
}

// Escape CDATA end sequence if present in text
function escapeCdata(text: string): string {
  return text.replace(/]]>/g, ']]]]><![CDATA[>');
}

function buildDescription(slug: string, fallbackDescription: string): string {
  const mdxPath = path.join(process.cwd(), 'src', 'content', 'blog', `${slug}.mdx`);
  let rawText = '';

  try {
    if (fs.existsSync(mdxPath)) {
      const mdxContent = fs.readFileSync(mdxPath, 'utf-8');
      rawText = mdxContent
        .replace(/^(import|export)\s.+$/gm, '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/[#*`_\[\]()]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    }
  } catch {
    // Fall back to post metadata description if MDX cannot be read
  }

  const source = rawText || fallbackDescription.replace(/\s+/g, ' ').trim();
  if (source.length <= MAX_DESCRIPTION_LENGTH) {
    return source;
  }

  return `${source.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd()}...`;
}

function generateRssFeed(): void {
  const lastBuildDate = new Date().toUTCString();

  const posts = Object.entries(blogPostsData)
    .map(([slug, post]) => {
      const parsedDate = new Date(post.date);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new Error(`Invalid date "${post.date}" for blog post "${slug}"`);
      }
      return {
        slug,
        ...post,
        parsedDate,
      };
    })
    .sort((a, b) => b.parsedDate.getTime() - a.parsedDate.getTime());

  const itemsXml = posts
    .map((post) => {
      const postUrl = `${SITE_URL}/blog/${post.slug}`;
      const pubDate = post.parsedDate.toUTCString();
      const cleanDesc = buildDescription(post.slug, post.description || post.title);

      return `
    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${postUrl}</link>
      <guid isPermaLink="true">${postUrl}</guid>
      <pubDate>${pubDate}</pubDate>
      <description><![CDATA[${escapeCdata(cleanDesc)}]]></description>
      <category>${escapeXml(post.category)}</category>
      <dc:creator>${escapeXml(post.author)}</dc:creator>
    </item>`;
    })
    .join('');

  const rssFeed = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>Rahul De - Blog</title>
    <link>${SITE_URL}/blog</link>
    <description>Exploring the art of engineering, the craft of code, and building impactful tech.</description>
    <language>en</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml" />${itemsXml}
  </channel>
</rss>
`;

  fs.mkdirSync(path.dirname(FEED_PATH), { recursive: true });
  fs.writeFileSync(FEED_PATH, rssFeed, 'utf-8');
  console.log(`\n✅ RSS Feed successfully generated at ${FEED_PATH} (${posts.length} posts)\n`);
}

generateRssFeed();
