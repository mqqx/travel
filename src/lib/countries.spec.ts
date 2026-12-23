import { describe, expect, it } from 'vitest';
import { compare, COUNTRIES, findCountry, sortedCountries, summarize, flag } from './countries';

describe('COUNTRIES', () => {
	it('shouldKeyEveryCountryUniquely_whenBuiltFromNaturalEarth', () => {
		const ids = COUNTRIES.map((c) => c.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toEqual(expect.arrayContaining(['DEU', 'FRA', 'NOR', 'KOS']));
	});
});

describe('findCountry', () => {
	it('shouldFindTheCountry_whenTypedInEitherLanguage', () => {
		expect(findCountry('Germany')?.id).toBe('DEU');
		expect(findCountry('deutschland')?.id).toBe('DEU');
		expect(findCountry('  Japan ')?.id).toBe('JPN');
	});

	it('shouldFindNothing_whenTheNameIsUnknownOrEmpty', () => {
		expect(findCountry('Atlantis')).toBeUndefined();
		expect(findCountry(' ')).toBeUndefined();
	});
});

describe('sortedCountries', () => {
	it('shouldSortByTheNameInTheLanguage_whenListingCountries', () => {
		const first = (locale: 'en' | 'de') => sortedCountries(locale)[0].name[locale];
		expect(first('en')).toBe('Afghanistan');
		expect(sortedCountries('de').findIndex((c) => c.id === 'EGY')).toBeLessThan(
			sortedCountries('de').findIndex((c) => c.id === 'ALB')
		);
	});
});

describe('summarize', () => {
	it('shouldCountVisitedAndLived_whenCountingCountriesBeenTo', () => {
		const summary = summarize({ DEU: 'lived', FRA: 'visited', JPN: 'wish' });
		expect(summary.been).toBe(2);
		expect(summary.byStatus).toEqual({ visited: 1, lived: 1, wish: 1 });
	});

	it('shouldIgnoreWishes_whenCountingContinents', () => {
		expect(summarize({ DEU: 'visited', AUT: 'visited', JPN: 'wish' }).continents).toBe(1);
		expect(summarize({ DEU: 'visited', JPN: 'lived' }).continents).toBe(2);
	});

	it('shouldSkipCodes_whenTheCountryIsUnknown', () => {
		expect(summarize({ XXX: 'visited' })).toEqual({
			been: 0,
			byStatus: { visited: 0, lived: 0, wish: 0 },
			continents: 0
		});
	});
});

describe('compare', () => {
	it('shouldTreatLivedLikeVisited_whenComparingCountriesBeenTo', () => {
		const { marks } = compare(
			{ DEU: 'lived', FRA: 'visited', ITA: 'visited' },
			{ DEU: 'visited', ESP: 'lived', ITA: 'wish' }
		);
		expect(marks).toEqual({ DEU: 'both', FRA: 'mine', ITA: 'mine', ESP: 'theirs' });
	});

	it('shouldPointToTheOther_whenTheyHaveBeenWhereIWishToGo', () => {
		const result = compare(
			{ JPN: 'wish', PER: 'wish', NZL: 'wish' },
			{ JPN: 'visited', PER: 'wish' }
		);
		expect(result.marks).toEqual({ JPN: 'theirs', PER: 'together' });
		expect(result.askThem).toEqual(['JPN']);
	});
});

describe('flag', () => {
	it('shouldBeTheCountrysEmoji_whenItHasAnIsoCode', () => {
		expect(['DEU', 'FRA', 'KOS'].map(flag)).toEqual(['🇩🇪', '🇫🇷', '🇽🇰']);
	});

	it('shouldBeEmpty_whenTheAreaHasNoCodeOfItsOwn', () => {
		expect(flag('CYN')).toBe('');
	});
});
