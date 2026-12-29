<script lang="ts">
  import { localIso } from '../data/bulk.ts';
  import type { PriceFile } from '../data/files.ts';
  import { hourly } from '../data/summary.ts';
  import { REGIONS } from '../data/types.ts';
  import { dayTicks, fmtDay, fmtDayTime, price, short } from '../lib/format.ts';
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app, pldStale } from '../lib/state.svelte.ts';
  import Causes from './Causes.svelte';
  import Change from './Change.svelte';
  import Lines from './Lines.svelte';
  import NoFile from './NoFile.svelte';
  import Term from './Term.svelte';

  const PAIRS = [['S', 'SE'], ['SE', 'NE'], ['N', 'SE'], ['N', 'NE']] as const;
  let pair = $state('SE>NE');
  const [a, b] = $derived(pair.split('>') as ['S' | 'SE' | 'N', 'SE' | 'NE']);
  const pld = $derived(files.pld.value), cmo = $derived(files.cmo.value), ex = $derived(files.exchanges.value);
  const stale = $derived(!!pld && pldStale(pld, app.now));
  const regions = $derived(app.area === 'BR' ? REGIONS : [app.area]);
  const week = (p: PriceFile) => {
    const n = (7 * 1440) / p.stepMin, total = p.regions.SE.length, start = Date.parse(p.start) + (total - n) * p.stepMin * 60e3;
    const values = Object.fromEntries(REGIONS.map(r => [r, p.regions[r].slice(-n)]));
    return { n, start, values, top: Math.max(1, ...REGIONS.flatMap(r => values[r]!.map(v => v ?? 0))) };
  };
  const spread = $derived.by(() => {
    if (!pld || !ex) return null;
    const p = hourly(pld, Date.parse(ex.start), 168);
    const values = p[a].map((v, i) => (v === null || p[b][i] == null ? null : v - p[b][i]!));
    return values.some(v => v !== null) ? values : null;
  });
  // At least R$ 10 of range, so that a difference of a centavo does not look like a peak.
  const wide = (s: (number | null)[]): [number, number] => { const v = s.filter(x => x !== null) as number[]; return [Math.min(0, ...v), Math.max(10, ...v)]; };
  const reais = (v: number) => short(v);
</script>

{#snippet prices(p: PriceFile)}
  {const w = $derived(week(p))}
  {#each regions as r (r)}
    <h3>{t(`region.${r}`)}</h3>
    <Lines label={t('chart.read', { label: t(`region.${r}`) })} lines={[{ label: 'R$/MWh', values: w.values[r]! }]} domain={[0, w.top]} fmt={reais} exact={price} height={72} fill
      when={i => fmtDayTime(w.start + i * p.stepMin * 60e3)} ticks={dayTicks(w.start, w.n, p.stepMin)} save={{ title: `${p === pld ? 'PLD' : 'CMO'}, ${t(`region.${r}`)}`, source: `${p === pld ? 'CCEE' : 'ONS'} (CC BY 4.0), ${p.dataTo.slice(0, 10)}`, unit: 'R$/MWh', stamp: i => localIso(w.start + i * p.stepMin * 60e3) }} />
  {/each}
{/snippet}

{#snippet spot()}
  <h2><Term label={t('market.pld')} help={t('market.pldHelp')} /></h2>
  {#if pld}
    <p class="time">{t('status.dataTo', { date: fmtDayTime(Date.parse(pld.dataTo)) })} · {t('market.week')} · R$/MWh</p>
    {@render prices(pld)}
    <p class="under">{t('about.attribution', { source: 'CCEE (CC BY 4.0)' })}</p>
  {:else}<NoFile file={files.pld} />{/if}
{/snippet}

{#snippet marginal()}
  <h2><Term label={t('market.cmo')} help={t('market.cmoHelp')} /></h2>
  {#if cmo}
    <p class="time">{t('status.dataTo', { date: fmtDayTime(Date.parse(cmo.dataTo)) })} · {t('market.week')} · R$/MWh</p>
    <p class="time">{t('market.notPrice')}</p>
    {@render prices(cmo)}
    <p class="under">{t('about.attribution', { source: 'ONS (CC BY 4.0)' })}</p>
  {:else}<NoFile file={files.cmo} />{/if}
{/snippet}

<Change />
{#if stale && pld}<p class="gap"><strong>{t('market.stale', { date: fmtDay(Date.parse(pld.dataTo)) })}</strong></p>{/if}
{#if stale || files.pld.state === 'failed'}{@render marginal()}{@render spot()}{:else}{@render spot()}{@render marginal()}{/if}

<Causes />

<h2>{t('market.spread')}</h2>
<label class="pick">{t('market.pair')}
  <select bind:value={pair}>{#each PAIRS as [x, y] (x + y)}<option value={`${x}>${y}`}>{t(`region.${x}`)} – {t(`region.${y}`)}</option>{/each}</select>
</label>
{#if ex && spread}
  {const start = $derived(Date.parse(ex.start))}
  <h3>{t('market.spreadOf', { a: t(`region.${a}`), b: t(`region.${b}`) })}</h3>
  <Lines label={t('chart.read', { label: t('market.spread') })} lines={[{ label: t('market.spread'), values: spread }]} domain={wide(spread)} fmt={reais} exact={price} height={80} when={i => fmtDayTime(start + i * 3600e3)} ticks={dayTicks(start, 168, 60)} save={{ title: t('market.spreadOf', { a: t(`region.${a}`), b: t(`region.${b}`) }), source: `CCEE (CC BY 4.0), ${ex.dataTo.slice(0, 10)}`, unit: 'R$/MWh', stamp: i => localIso(start + i * 3600e3) }} />
  <h3>{t('market.flowSame', { a: t(`region.${a}`), b: t(`region.${b}`) })}</h3>
  <Lines label={t('chart.read', { label: t('flow.title') })} lines={[{ label: t('flow.actual'), values: ex.corridors[pair]!.actual.map(v => (v === null ? null : v / 1000)) }]} fmt={v => `${short(v)}\u00a0GW`} height={80} when={i => fmtDayTime(start + i * 3600e3)} ticks={dayTicks(start, 168, 60)} save={{ title: t('market.flowSame', { a: t(`region.${a}`), b: t(`region.${b}`) }), source: `ONS (CC BY 4.0), ${ex.dataTo.slice(0, 10)}`, unit: 'GW', stamp: i => localIso(start + i * 3600e3) }} />
{:else}<p class="gap">{t('status.noData')}</p>{/if}

<style>
  .pick { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; font-size: 14px; }
  select { font: inherit; color: inherit; background: var(--paper); border: 1px solid var(--ink-3); border-radius: 4px; padding: 6px 8px; min-height: 40px; max-width: 100%; }
</style>
