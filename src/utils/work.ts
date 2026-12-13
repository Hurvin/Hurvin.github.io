import type { WorkEntry } from '../types/work'
import { getCollection } from 'astro:content'

/** All published works, ordered deterministically by file id. */
export async function getWorks(): Promise<WorkEntry[]> {
	const works = await getCollection('works', ({ data }) => !data.draft)
	return works.sort((a, b) => a.id.localeCompare(b.id))
}
