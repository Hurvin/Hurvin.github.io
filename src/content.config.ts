import { glob } from 'astro/loaders'
import { z } from 'astro/zod'
import { defineCollection } from 'astro:content'
import blogConfig from '../blog.config'
import {
	isAllowedImageSource,
	isPublicImage,
	isRemoteImage,
	normalizeOptionalImageValue,
} from './utils/image'

const datePattern = /^\d{4}-\d{2}-\d{2}$/
const articleDate = z.preprocess(
	value => (value instanceof Date ? value.toISOString().slice(0, 10) : value),
	z.string().regex(datePattern, '日期必须使用 YYYY-MM-DD'),
)

const slugPattern =
	/^[A-Z0-9\u4E00-\u9FFF](?:[\w\u4E00-\u9FFF.-]*[A-Z0-9\u4E00-\u9FFF])?(?:\/[A-Z0-9\u4E00-\u9FFF](?:[\w\u4E00-\u9FFF.-]*[A-Z0-9\u4E00-\u9FFF])?)*$/i

const articles = defineCollection({
	loader: glob({ base: './content/posts', pattern: '**/*.md' }),
	schema: ({ image }) =>
		z.object({
			title: z.string().min(1),
			description: z.string().min(1).optional(),
			excerpt: z.string().optional(),
			date: articleDate,
			collection: z.string().min(1).optional(),
			type: z.enum(['default', 'story']).default('default'),
			slug: z
				.string()
				.regex(
					slugPattern,
					'slug 只能包含字母、数字、汉字、连字符、下划线和点，可用 / 分隔多级路径',
				)
				.optional(),
			tags: z.array(z.string()).optional(),
			cover: z.preprocess(
				normalizeOptionalImageValue,
				z
					.union([
						// Public and remote URLs bypass Astro's local image importer.
						z
							.string()
							.refine(source => isPublicImage(source) || isRemoteImage(source)),
						image(),
					])
					.refine(
						source =>
							typeof source !== 'string' ||
							isAllowedImageSource(source, blogConfig.imageDomains),
						'远程封面域名未加入 imageDomains',
					)
					.optional(),
			),
			coverAlt: z.preprocess(
				normalizeOptionalImageValue,
				z.string().optional(),
			),
			draft: z.boolean().default(false),
			no_comments: z.boolean().optional(),
			about: z.boolean().optional(),
			extra_info: z.string().optional(),
			copyright: z
				.object({
					author: z.string().min(1).optional(),
					license: z.string().min(1).optional(),
					licenseUrl: z.url().optional(),
				})
				.optional(),
		}),
})

const optionalTitle = z.string().trim().nullish()

const works = defineCollection({
	loader: glob({ base: './content/works', pattern: '**/*.md' }),
	schema: ({ image }) =>
		z.object({
			title: z.string().min(1),
			description: z.string().min(1),
			category: z.string().min(1),
			repo_url: z.url(),
			preview_url: z.url().optional(),
			cover: z.preprocess(
				normalizeOptionalImageValue,
				z
					.union([
						// Public and remote URLs bypass Astro's local image importer.
						z
							.string()
							.refine(source => isPublicImage(source) || isRemoteImage(source)),
						image(),
					])
					.refine(
						source =>
							typeof source !== 'string' ||
							isAllowedImageSource(source, blogConfig.imageDomains),
						'远程封面域名未加入 imageDomains',
					)
					.optional(),
			),
			badge: z.string().optional(),
			captions: z
				.object({
					cover: optionalTitle,
					note: optionalTitle,
					repo: optionalTitle,
				})
				.optional(),
			draft: z.boolean().default(false),
		}),
})

const mediaFolder = z.object({
	title: z.string().trim().min(1),
	draft: z.boolean().default(false),
})

const shareUrl = z.preprocess(
	value => (value === '' || value === null ? undefined : value),
	z.url({ protocol: /^https?$/ }).optional(),
)

const albums = defineCollection({
	loader: glob({ base: './content/albums', pattern: '**/*.yaml' }),
	schema: ({ image }) =>
		mediaFolder.extend({
			photos: z
				.array(
					z.object({
						src: image(),
						alt: z.string().trim().min(1),
						title: optionalTitle,
					}),
				)
				.min(1),
		}),
})

const playlists = defineCollection({
	loader: glob({ base: './content/playlists', pattern: '**/*.yaml' }),
	schema: ({ image }) =>
		mediaFolder.extend({
			share_url: shareUrl,
			tracks: z
				.array(
					z.object({
						title: optionalTitle,
						artist: z.string().trim().min(1),
						cover: z.union([
							z
								.string()
								.regex(
									/^https:\/\/y\.gtimg\.cn\/music\/photo_new\/T002R500x500M000[a-zA-Z0-9]{14}\.jpg$/,
								),
							image(),
						]),
						share_url: shareUrl,
					}),
				)
				.min(1),
		}),
})

const events = defineCollection({
	loader: glob({ base: './content/events', pattern: '**/*.md' }),
	schema: ({ image }) =>
		z.object({
			title: z.string().trim().min(1),
			date: articleDate,
			location: z.string().optional(),
			photos: z
				.array(
					z.object({ src: image(), alt: z.string(), title: optionalTitle }),
				)
				.default([]),
			draft: z.boolean().default(false),
		}),
})

const pages = defineCollection({
	loader: glob({
		base: './content',
		pattern: [
			'**/*.md',
			'!posts/**',
			'!works/**',
			'!events/**',
			'!albums/**',
			'!playlists/**',
		],
	}),
	schema: z.object({
		title: z.string().min(1),
		description: z.string().min(1),
		comment: z.boolean().optional(),
		gallery: z.enum(['albums', 'playlists']).optional(),
	}),
})

export const collections = { articles, works, albums, playlists, events, pages }
