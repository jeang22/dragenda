

export function resolveMpRecurringFromValidity(validity: string) {
	const v = String(validity || 'MONTHLY').toUpperCase();
	if (v === 'ANNUAL') return { frequency: 12, frequency_type: 'months' as const };
	if (v === 'SEMIANNUAL') return { frequency: 6, frequency_type: 'months' as const };
	if (v === 'QUARTERLY') return { frequency: 3, frequency_type: 'months' as const };
	return { frequency: 1, frequency_type: 'months' as const };
}
export function normalizeCouponCode(raw: unknown) {
	const c = String(raw || '').trim().toUpperCase();
	return c.replace(/[^A-Z0-9_-]/g, '');
}
export function applyPercentDiscount(amount: number, percent: number) {
	const pct = Math.max(0, Math.min(100, Math.floor(percent)));
	const base = Number(amount);
	const discountedAmount = Math.round((base * (1 - pct / 100)) * 100) / 100;
	const discountValue = Math.round((base - discountedAmount) * 100) / 100;
	return { discountedAmount, discountValue, percent: pct };
}
export function addDays(date: Date, days: number) {
	const d = new Date(date);
	d.setDate(d.getDate() + days);
	return d;
}
export function diffDays(from: Date, to: Date) {
	const ms = to.getTime() - from.getTime();
	return Math.floor(ms / (24 * 60 * 60 * 1000));
}
export function extractPixInfoFromGatewayResponse(raw: any) {
	try {
		const point = raw?.point_of_interaction?.transaction_data;
		const qrCodeBase64 = point?.qr_code_base64 || undefined;
		const pixCopyPaste = point?.qr_code || undefined;
		const pixExpiresAt = raw?.date_of_expiration ? new Date(raw.date_of_expiration).toISOString() : undefined;
		const checkoutUrl = raw?.init_point || raw?.point_of_interaction?.transaction_data?.ticket_url || undefined;
		return { qrCodeBase64, pixCopyPaste, pixExpiresAt, checkoutUrl };
	} catch {
		return { qrCodeBase64: undefined, pixCopyPaste: undefined, pixExpiresAt: undefined, checkoutUrl: undefined };
	}
}
