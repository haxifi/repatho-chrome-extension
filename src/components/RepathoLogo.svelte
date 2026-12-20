<script lang="ts">
  interface Props {
    size?: number;
    className?: string;
    label?: string;
  }

  let { size = 32, className = '', label = 'Repatho logo' }: Props = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 128 128"
  fill="none"
  role="img"
  aria-label={label}
  class={className}
>
  <rect x="0" y="0" width="128" height="128" rx="28" fill="#0067C0" />
  <line
    x1="28"
    y1="40"
    x2="50"
    y2="40"
    stroke="#FFFFFF"
    stroke-opacity="0.34"
    stroke-width="9"
    stroke-linecap="round"
  />
  <line
    x1="78"
    y1="88"
    x2="100"
    y2="88"
    stroke="#FFFFFF"
    stroke-opacity="0.34"
    stroke-width="9"
    stroke-linecap="round"
  />
  <path
    d="M 41 88 C 64 88, 64 40, 87 40"
    stroke="#FFFFFF"
    stroke-width="10"
    stroke-linecap="round"
  />
  <circle cx="35" cy="88" r="10" fill="#0067C0" stroke="#FFFFFF" stroke-width="8.5" />
  <circle cx="93" cy="40" r="13" fill="#FFFFFF" />
  <circle cx="93" cy="40" r="6.5" fill="#38BDF8" />
</svg>
