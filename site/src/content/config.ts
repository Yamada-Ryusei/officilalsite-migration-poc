import { defineCollection, z } from 'astro:content';

const postSchema = z.object({
  id: z.number(),
  title: z.string(),
  pubDate: z.date(),
  updatedDate: z.date().optional(),
  excerpt: z.string(),
  tags: z.array(z.string()).default([]),
  coverImage: z.string().optional(),
  metaTitle: z.string().optional(),
  metaDescription: z.string().optional(),
  ogImage: z.string().optional(),
});

const blog = defineCollection({
  type: 'content',
  schema: postSchema,
});

const news = defineCollection({
  type: 'content',
  schema: postSchema,
});

export const collections = { blog, news };
