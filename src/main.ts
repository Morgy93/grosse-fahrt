import '@fontsource-variable/big-shoulders-stencil/wght.css';
import '@fontsource-variable/sofia-sans-semi-condensed/wght-italic.css';
import '@fontsource-variable/sofia-sans-semi-condensed/wght.css';
import { mount } from 'svelte';
import './ui/app.css';
import App from './ui/App.svelte';

mount(App, { target: document.getElementById('app')! });
