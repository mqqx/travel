<script lang="ts">
	import { messages, type Locale } from '#lib/i18n.ts';
	import { MAP_STYLES, type MapStyle } from '#lib/styles.ts';

	interface Props {
		value: MapStyle;
		locale: Locale;
		/** Set inside a form, so the choice posts with it */
		name?: string;
		onchange?: (style: MapStyle) => void;
	}

	let { value = $bindable(), locale, name, onchange }: Props = $props();

	const t = $derived(messages[locale]);
</script>

<fieldset>
	<legend>{t.mapStyle}</legend>
	<div class="choices">
		{#each MAP_STYLES as style (style)}
			<label class="choice">
				<input
					type="radio"
					{name}
					value={style}
					checked={value === style}
					onchange={() => {
						value = style;
						onchange?.(style);
					}}
				/>
				<img src="/styles/{style}.jpg" alt="" width="240" height="160" />
				<span>{t.mapStyles[style]}</span>
			</label>
		{/each}
	</div>
</fieldset>

<style>
	fieldset {
		border: none;
		margin: 0;
		padding: 0;
		min-width: 0;
	}
	legend {
		padding: 0;
		margin-bottom: 0.4rem;
	}
	.choices {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.choice {
		display: grid;
		gap: 0.25rem;
		cursor: pointer;
		font-size: 0.85rem;
		text-align: center;
	}
	img {
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 2;
		object-fit: cover;
		border-radius: 8px;
		border: 2px solid var(--line);
	}
	input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	input:checked ~ img {
		border-color: var(--accent);
		box-shadow: 0 0 0 2px var(--accent);
	}
	input:checked ~ span {
		font-weight: 600;
		color: var(--accent);
	}
	input:focus-visible ~ img {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
</style>
