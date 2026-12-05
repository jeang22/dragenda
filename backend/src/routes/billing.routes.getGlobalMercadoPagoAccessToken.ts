import { getDbPool } from '../database';

export const parseJsonSafe = <T>(val: unknown, fallback: T): T => {
	if (val === null || val === undefined) return fallback;
	if (typeof val === 'object') return val as T;
	if (typeof val === 'string') {
		try {
			return JSON.parse(val) as T;
		} catch {
			return fallback;
		}
	}
	return fallback;
};
export async function getGlobalMercadoPagoAccessToken(): Promise<string | null> {
	const pool = getDbPool();
	try {
		const r = await pool.query("SELECT value FROM global_config WHERE key = 'mercado_pago_split'");
		if (r.rows.length === 0) return null;
		const cfg = parseJsonSafe<any>(r.rows[0].value, {});
		const active = cfg?.active;
		const token = String(cfg?.access_token || '').trim();
		if (!token) return null;
		// If active is explicitly false, treat as disabled.
		if (active === false) return null;
		return token;
	} catch {
		return null;
	}
}
export async function getGlobalMercadoPagoPublicKey(): Promise<string | null> {
	const pool = getDbPool();
	try {
		const r = await pool.query("SELECT value FROM global_config WHERE key = 'mercado_pago_split'");
		if (r.rows.length === 0) return null;
		const cfg = parseJsonSafe<any>(r.rows[0].value, {});
		const active = cfg?.active;
		const pk = String(cfg?.public_key || '').trim();
		if (!pk) return null;
		if (active === false) return null;
		return pk;
	} catch {
		return null;
	}
}
