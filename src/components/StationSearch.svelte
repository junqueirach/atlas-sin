<script lang="ts">
  import { t } from '../lib/i18n.ts';
  import { files } from '../lib/remote.svelte.ts';
  import { app } from '../lib/state.svelte.ts';
  import NoFile from './NoFile.svelte';
  import Search from './Search.svelte';

  const own = $derived((files.stations.value?.stations ?? []).filter(s => app.area === 'BR' || s.region === app.area).map(s => ({ id: s.id, name: `${s.name}, ${s.uf}`, note: `${s.kv.join(' / ')} kV` })));
</script>

{#if files.stations.value}
  <Search label={t('st.search')} none={t('st.none')} items={own} chosen={app.station} pick={id => app.chooseStation(id)} />
  <p class="time">{t('st.which')}</p>
{:else}<NoFile file={files.stations} />{/if}
