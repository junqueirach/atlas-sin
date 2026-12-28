<script lang="ts">
  // Marks distributed generation as an estimate, in any SVG.
  let { id }: { id: string } = $props();
</script>

<pattern {id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
  <rect width="5" height="5" fill="var(--dg)" />
  <rect width="2" height="5" fill="var(--solar)" />
</pattern>
