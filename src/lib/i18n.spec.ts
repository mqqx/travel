import { describe, expect, it } from 'vitest';
import { pickLocale } from './i18n';

describe('pickLocale', () => {
	it('shouldPickGerman_whenTheBrowsersFirstLanguageIsGerman', () => {
		expect(pickLocale(undefined, 'de-DE,de;q=0.9,en;q=0.8')).toBe('de');
		expect(pickLocale(undefined, 'de-AT')).toBe('de');
		expect(pickLocale(undefined, 'de')).toBe('de');
	});

	it('shouldPickEnglish_whenTheBrowsersFirstLanguageIsNotGerman', () => {
		expect(pickLocale(undefined, 'en-US,en;q=0.9,de;q=0.8')).toBe('en');
		expect(pickLocale(undefined, 'fr-FR,fr;q=0.9')).toBe('en');
		expect(pickLocale(undefined, 'dev')).toBe('en');
	});

	it('shouldPickEnglish_whenTheBrowserSendsNoLanguage', () => {
		expect(pickLocale(undefined, null)).toBe('en');
		expect(pickLocale(undefined, '')).toBe('en');
	});

	it('shouldKeepTheChoice_whenALanguageWasPickedWithTheSwitch', () => {
		expect(pickLocale('en', 'de-DE')).toBe('en');
		expect(pickLocale('de', 'en-US')).toBe('de');
	});

	it('shouldIgnoreTheCookie_whenItNamesNoKnownLanguage', () => {
		expect(pickLocale('fr', 'de-DE')).toBe('de');
	});
});
