(() => {
    const storageKey = 'portfolio-theme';
    const themes = ['petroleo', 'grafito', 'ambar'];
    const root = document.documentElement;
    let theme = themes[0];

    try {
        const saved = localStorage.getItem(storageKey);
        if (themes.includes(saved)) theme = saved;
    } catch {
        // The selector still applies the theme for the current page.
    }
    root.dataset.theme = theme;

    document.addEventListener('DOMContentLoaded', () => {
        const selector = document.querySelector('#portfolio-theme');
        if (!selector) return;

        selector.value = theme;
        selector.closest('.theme-control').hidden = false;
        selector.addEventListener('change', () => {
            root.dataset.theme = selector.value;
            try {
                localStorage.setItem(storageKey, selector.value);
            } catch {
                // Keep the applied theme when storage is unavailable.
            }
        });
    });
})();
