// Apply the preference before rendering so a saved dark theme does not flash white.
(()=>{try{const saved=localStorage.getItem('movimentacoes-ui-theme');const theme=['light','dark'].includes(saved)?saved:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=theme;document.documentElement.style.colorScheme=theme;}catch{}})();
