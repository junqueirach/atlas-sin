<script lang="ts">
  import GridMap from './components/GridMap.svelte';
  import Panel from './components/Panel.svelte';
  import Timeline from './components/Timeline.svelte';
  import { fmtDay, fmtDayTime } from './lib/format.ts';
  import { lang, LANG_NAMES, LANGS, t } from './lib/i18n.ts';
  import { app, READY, TABS } from './lib/state.svelte.ts';
  import { site } from './site.config.ts';

  app.start();

  // `query` reads the state, so the links follow it.
  const query = $derived(app.query());
  let theme = $state(document.documentElement.dataset.theme ?? 'light');
  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('theme', theme); } catch { /* storage may be off */ }
  }
  let copied = $state(false);
  async function share() {
    app.writeUrl();
    try { await navigator.clipboard.writeText(location.href); copied = true; setTimeout(() => (copied = false), 2000); } catch { /* the address bar holds the same link */ }
  }
  const notice = $derived.by(() => {
    if (!app.online) return t('status.offline');
    if (app.sample) return t('status.sample', { from: fmtDay(Date.parse(app.readings[0]!.t)), to: fmtDay(Date.parse(app.latest!.t)) });
    if (!app.latest) return null;
    const late = app.delayed ? t('status.delayed', { time: fmtDayTime(Date.parse(app.latest.t)) }) : '';
    return [app.source === 'down' ? t('status.sourceDown') : '', late].filter(Boolean).join(' ') || null;
  });
</script>

<div class="page">
  <a class="skip" href="#panel">{t('a11y.skip')}</a>
  <header class="top">
    <div class="brand"><strong>{site.name}</strong><span>{t('site.tagline')}</span></div>
    <nav class="tabs" aria-label={t('a11y.views')}>
      {#each TABS as tab (tab)}
        <button disabled={!READY.includes(tab)} aria-current={app.tab === tab ? 'page' : undefined} onclick={() => { app.tab = tab; app.writeUrl(); }}>{t(`tab.${tab}`)}</button>
      {/each}
    </nav>
    <div class="tools">
      <button onclick={share}>{t(copied ? 'nav.shared' : 'nav.share')}</button>
      <button class="theme" onclick={toggleTheme} aria-label={t(theme === 'dark' ? 'nav.themeLight' : 'nav.themeDark')} title={t(theme === 'dark' ? 'nav.themeLight' : 'nav.themeDark')}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor" /></svg>
      </button>
      <nav aria-label={t('nav.language')}>
        {#each LANGS as l (l)}<a href={`${import.meta.env.BASE_URL}${l}/${query}`} hreflang={l} lang={l} aria-label={LANG_NAMES[l]} aria-current={l === lang ? 'true' : undefined}>{l.toUpperCase()}</a>{/each}
      </nav>
    </div>
  </header>
  <main>
    <div class="stage">
      <div class="notice" role="status">{#if notice}<p>{notice}</p>{/if}</div>
      <div class="map-area"><GridMap /></div>
    </div>
    <aside><Panel /></aside>
  </main>
  <footer><Timeline /></footer>
</div>

<style>
  .page { display: grid; grid-template-rows: auto 1fr auto; height: 100dvh; }
  .skip { position: absolute; left: -999px; z-index: 5; background: var(--paper); padding: 8px 14px; }
  .skip:focus { left: 8px; top: 8px; }
  .top { display: flex; align-items: center; gap: 24px; padding: 0 20px; min-height: 58px; background: var(--paper); border-bottom: 1px solid var(--line); }
  .brand strong { display: block; font-size: 19px; line-height: 1.15; font-weight: 700; white-space: nowrap; }
  .brand span { font-size: 13px; color: var(--ink-2); white-space: nowrap; }
  .tabs { display: flex; flex: 1; align-self: stretch; gap: 2px; min-width: 0; }
  .tabs button { border: 0; background: none; padding: 0 13px; border-bottom: 3px solid transparent; border-top: 3px solid transparent; white-space: nowrap; }
  .tabs button[aria-current] { border-bottom-color: var(--ink); font-weight: 650; }
  .tabs button:disabled { color: var(--ink-3); cursor: default; }
  .tools { display: flex; align-items: center; gap: 8px; }
  .tools button { border: 0; background: none; min-height: 40px; padding: 0 8px; white-space: nowrap; }
  .theme svg { display: block; width: 20px; height: 20px; }
  .tools nav { display: flex; }
  .tools a { padding: 9px 8px; color: var(--ink-2); text-decoration: none; }
  .tools a[aria-current] { color: var(--ink); font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }
  main { position: relative; display: grid; grid-template-columns: 340px 1fr; min-height: 0; }
  aside { grid-row: 1; grid-column: 1; overflow-y: auto; background: var(--paper); border-right: 1px solid var(--line); }
  .stage { grid-row: 1; grid-column: 2; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
  .map-area { flex: 1; min-height: 0; }
  .notice p { margin: 0; padding: 7px 20px; font-size: 14px; background: var(--paper); border-bottom: 1px solid var(--line); border-left: 4px solid var(--warn); }
  @media (max-width: 1180px) and (min-width: 761px) { .brand span { display: none; } .top { gap: 12px; } .tabs { overflow-x: auto; } }
  @media (max-width: 760px) {
    .page { display: block; height: auto; }
    .top { flex-wrap: wrap; gap: 0 12px; padding: 6px 0 0; }
    .brand { flex: 1; padding-left: 14px; }
    .brand span { display: none; }
    .tools { gap: 0; padding-right: 6px; }
    .tabs { order: 3; flex: 0 0 100%; overflow-x: auto; min-height: 44px; }
    main { display: block; }
    .map-area { flex: none; height: min(102vw, 62dvh); }
    .notice p { padding: 6px 14px; }
    footer { position: sticky; bottom: 0; z-index: 2; }
    aside { border: 0; border-top: 1px solid var(--line); }
  }
</style>
