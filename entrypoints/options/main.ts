import { mount } from 'svelte';
import { bootstrapInitialTheme } from '@/src/stores/theme.svelte';
import '@/src/assets/tailwind.css';
import App from './App.svelte';

bootstrapInitialTheme();

const target = document.getElementById('app');
if (!target) {
  throw new Error('Mount target #app was not found.');
}

mount(App, { target });
