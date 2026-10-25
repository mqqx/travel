import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => (value ? value : undefined);

export const variables = defineEnvVars({
	DATA_DIR: {
		description: 'Directory for the SQLite database',
		schema: (value) => value || './data'
	},
	CF_ACCESS_TEAM_DOMAIN: {
		description: 'Cloudflare Access team domain, e.g. example.cloudflareaccess.com',
		schema: optional
	},
	CF_ACCESS_AUD: {
		description: 'Application Audience (AUD) tag of the Cloudflare Access application',
		schema: optional
	},
	DEV_USER: {
		description: 'Email to act as when running `vite dev` without Cloudflare Access',
		schema: optional
	}
});
