<script lang="ts">
  import { t } from '../lib/i18n.ts';
  import { app } from '../lib/state.svelte.ts';
  import CurtailmentPanel from './CurtailmentPanel.svelte';
  import ExchangesPanel from './ExchangesPanel.svelte';
  import MarketPanel from './MarketPanel.svelte';
  import OutagesPanel from './OutagesPanel.svelte';
  import OverviewPanel from './OverviewPanel.svelte';
  import PlantsPanel from './PlantsPanel.svelte';
  import ReservoirsPanel from './ReservoirsPanel.svelte';

  const question = $derived(app.tab !== 'overview' ? t(`title.${app.tab}`) : app.cursor === null && !app.delayed ? t('title.overview') : t('time.last7'));
</script>

<section class="panel" id="panel" tabindex="-1" aria-labelledby="panel-title">
  <header>
    <p class="question">{question}</p>
    <h1 id="panel-title">{t(`region.${app.area}`)}</h1>
    {#if app.area !== 'BR'}<button class="link" onclick={() => app.select('BR')}>{t('region.BR')}</button>{/if}
  </header>
  {#if app.tab === 'overview'}<OverviewPanel />
  {:else if app.tab === 'reservoirs'}<ReservoirsPanel />
  {:else if app.tab === 'exchanges'}<ExchangesPanel />
  {:else if app.tab === 'market'}<MarketPanel />
  {:else if app.tab === 'plants'}<PlantsPanel />
  {:else if app.tab === 'outages'}<OutagesPanel />
  {:else}<CurtailmentPanel />{/if}
</section>
