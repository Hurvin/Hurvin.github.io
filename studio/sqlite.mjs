import { readFileSync } from 'node:fs'
export function connect(db) {
	db.exec(readFileSync(new URL('../box/schema.sql', import.meta.url), 'utf8'))
	// Expose the same prepared statement interface as D1.
	return {
		prepare(sql) {
			const statement = db.prepare(sql)
			return {
				bind(...params) {
					return {
						first: () => statement.get(...params),
						all: () => ({ results: statement.all(...params) }),
						run: () => ({ meta: statement.run(...params) }),
					}
				},
			}
		},
	}
}
