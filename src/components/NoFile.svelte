<script lang="ts">
  import { t } from '../lib/i18n.ts';
  import type { Remote } from '../lib/remote.svelte.ts';
  let { file }: { file: Remote<unknown> } = $props();
</script>

{#if file.state === 'failed'}<p class="gap"><strong>{t('status.noData')}.</strong> {t('status.missingFile')}</p>{:else}<p class="time">{t('status.loading')}</p>{/if}
