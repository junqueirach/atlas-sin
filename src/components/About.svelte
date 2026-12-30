<script lang="ts">
  import type { Key } from '../lib/i18n.ts';
  import { t } from '../lib/i18n.ts';
  import { dateMs, fmtDay, fmtDayTime, whole } from '../lib/format.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { site } from '../site.config.ts';

  let { onclose }: { onclose: () => void } = $props();
  let box = $state<HTMLDialogElement>();
  $effect(() => { box?.showModal(); void files.status.load(); void files.pld.load(); });

  const SOURCES: { name: string; href: string; text: Key; licence: string | null }[] = [
    { name: 'ONS', href: 'https://www.ons.org.br/', text: 'about.src.live', licence: null },
    { name: 'ONS Dados Abertos', href: 'https://dados.ons.org.br/', text: 'about.src.bulk', licence: 'CC BY 4.0' },
    { name: 'CCEE Dados Abertos', href: 'https://dadosabertos.ccee.org.br/dataset/pld_horario', text: 'about.src.ccee', licence: 'CC BY 4.0' },
    { name: 'EPE', href: 'https://gisepeprd2.epe.gov.br/WebMapEPE/', text: 'about.src.epe', licence: null },
    { name: 'Natural Earth', href: 'https://www.naturalearthdata.com/', text: 'about.src.geo', licence: null },
  ];
  const TERMS: [Key, Key][] = [['res.stored', 'res.storedHelp'], ['res.inflow', 'res.inflowHelp'], ['market.pld', 'market.pldHelp'], ['market.cmo', 'market.cmoHelp'], ['source.dg', 'source.dgNote'], ['curt.share', 'curt.shareHelp']];
  const LIMITS: Key[] = ['region.note', 'about.limit.dg', 'about.limit.hourly', 'about.limit.south', 'about.limit.glitch', 'about.limit.revise', 'flow.itaipuNote', 'flow.junction', 'curt.note'];
  /** Reservoir data are daily: a date alone must not turn into an hour, nor into UTC. */
  const when = (s: string): string => s.length === 10 ? fmtDay(dateMs(s)) : fmtDayTime(Date.parse(s));
  const SETS = ['live', 'archive', 'balance', 'demand', 'plan', 'exchanges', 'reservoirs', 'cmo', 'curtailment', 'plants', 'stations', 'outages'] as const;
</script>

<dialog bind:this={box} {onclose} aria-labelledby="about-title" onclick={e => { if (e.target === box) box.close(); }}>
  <div>
    <header><h1 id="about-title">{t('nav.about')}</h1><button onclick={() => box?.close()}>{t('nav.close')}</button></header>
    <p>{site.name}. {t('about.intro')} <strong>{t('site.independent')}</strong></p>
    <dl class="card">
      <dt>{t('about.version')}</dt><dd>{__VERSION__}</dd>
      <dt>{t('about.author')}</dt><dd>{site.author.name}, <a href={site.author.linkedin} rel="noopener">LinkedIn</a></dd>
      <dt>{t('about.email')}</dt><dd><a href={`mailto:${site.author.email}`}>{site.author.email}</a></dd>
      <dt>{t('about.code')}</dt><dd>MIT, <a href={site.code} rel="noopener">{t('about.source')}</a></dd>
    </dl>
    <p><a href={`${site.code}/issues`} rel="noopener">{t('about.report')}</a></p>
    <h2>{t('about.sources')}</h2>
    <ul>{#each SOURCES as s (s.text)}<li><a href={s.href} rel="noopener">{s.name}</a>: {t(s.text)}{#if s.licence}{' '}{t('about.licence')}: {s.licence}.{/if}</li>{/each}</ul>
    <p>{t('about.dataTerms')}</p>
    <h2>{t('about.updates')}</h2>
    <table><tbody>
      {#each SETS as k (k)}
        {const s = $derived(files.status.value?.[k])}
        <tr><th scope="row">{t(`data.${k}`)}</th><td>{s?.dataTo ? when(s.dataTo) : t('status.noData')}{#if s && !s.ok}{' '}({t('about.failed')}){/if}{#if s?.dropped}, {t('about.dropped', { value: whole(s.dropped) })}{/if}</td></tr>
      {/each}
      <tr><th scope="row">{t('data.pld')}</th><td>{files.pld.value ? when(files.pld.value.dataTo) : t('status.noData')}</td></tr>
    </tbody></table>
    <h2>{t('about.terms')}</h2>
    <dl>{#each TERMS as [k, h] (k)}<dt>{t(k)}</dt><dd>{t(h)}</dd>{/each}</dl>
    <h2>{t('about.limits')}</h2>
    <ul>{#each LIMITS as k (k)}<li>{t(k)}</li>{/each}</ul>
  </div>
</dialog>

<style>
  dialog { width: min(720px, calc(100vw - 24px)); max-height: calc(100dvh - 40px); padding: 0; border: 1px solid var(--ink-3); border-radius: 6px; background: var(--paper); color: var(--ink); }
  dialog::backdrop { background: rgb(20 30 38 / 0.5); }
  dialog > div { padding: 20px 24px 28px; }
  header { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  header button { border: 1px solid var(--ink-3); background: none; border-radius: 4px; padding: 0 14px; min-height: 40px; }
  h1 { font-size: 24px; margin: 0; }
  h2 { font-size: 17px; margin: 22px 0 6px; }
  ul { margin: 0; padding-left: 20px; }
  li { margin-bottom: 5px; }
  dt { font-weight: 600; } dd { margin: 0 0 8px; }
  .card { display: grid; grid-template-columns: max-content 1fr; gap: 4px 16px; margin: 14px 0 0; } .card dd { margin: 0; overflow-wrap: anywhere; }
  th { text-align: left; font-weight: 500; padding: 4px 16px 4px 0; vertical-align: top; } td { padding: 4px 0; }
</style>
