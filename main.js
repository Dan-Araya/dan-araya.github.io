(() => {
    const output = document.querySelector('#terminal-output');
    const files = Array.from(document.querySelectorAll('.nav__item'), (link) => ({
        link,
        name: link.dataset.file,
        section: document.querySelector(link.hash)
    }));
    const home = files[0];
    const projects = files.find((file) => file.link.hash === '#projects');
    const currentNote = document.querySelector('#currentNote');
    const status = document.querySelector('#sectionStatus');
    const form = document.querySelector('#terminal-command');
    const input = document.querySelector('#command');
    const feedback = document.querySelector('#command-feedback');
    const shortcut = document.querySelector('.shortcut');
    const spanish = document.documentElement.lang === 'es';
    const projectDirectory = spanish ? 'proyectos' : 'projects';
    const messages = spanish ? {
        help: 'ls · listar archivos | ls proyectos/ · ver proyectos | cat <archivo> · abrir un archivo | whoami · volver al inicio',
        missing: 'Archivo desconocido. Usa ls para ver los nombres.',
        unknown: 'Comando desconocido. Escribe help para ver los comandos.'
    } : {
        help: 'ls · list files | ls projects/ · view projects | cat <file> · open a file | whoami · return home',
        missing: 'Unknown file. Use ls to see the filenames.',
        unknown: 'Unknown command. Type help to see the commands.'
    };
    let activeFile;

    function showFile(file) {
        activeFile = file;
        for (const entry of files) {
            entry.section.hidden = entry !== file;
            if (entry === file) entry.link.setAttribute('aria-current', 'location');
            else entry.link.removeAttribute('aria-current');
        }

        currentNote.textContent = file.name;
        status.textContent = `${files.indexOf(file) + 1}/${files.length}`;
        output.scrollTop = 0;
    }

    function syncLocation() {
        const hash = window.location.hash;
        if (hash === '#terminal-output' && activeFile) return;
        showFile(files.find((file) => file.link.hash === hash) || home);
    }

    function openFile(file) {
        if (file.link.hash !== window.location.hash) {
            history.pushState(null, '', file.link.hash);
        }
        showFile(file);
        output.focus();
    }

    document.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest('.nav__item, .workspace-brand, .skip-link');
        if (!link) return;

        event.preventDefault();
        if (link.hash === '#terminal-output') {
            output.focus();
            return;
        }
        openFile(files.find((file) => file.link.hash === link.hash));
    });

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const [command, argument, extra] = input.value.trim().toLowerCase().split(/\s+/);
        if (!command) return;

        input.value = '';
        feedback.textContent = '';
        if (command === 'whoami' && !argument) {
            openFile(home);
        } else if (command === 'ls' && !extra && argument?.replace(/\/$/, '') === projectDirectory) {
            openFile(projects);
        } else if (command === 'ls' && !argument) {
            feedback.textContent = files.map((file) => file.name).join(' · ');
        } else if (command === 'help' && !argument) {
            feedback.textContent = messages.help;
        } else if (command === 'cat' && !extra) {
            const file = files.find((entry) => entry.name === argument || entry.name.replace(/\.md$/, '') === argument);
            if (file) openFile(file);
            else feedback.textContent = messages.missing;
        } else {
            feedback.textContent = messages.unknown;
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.isComposing) return;
        if (event.altKey && event.code === 'Slash') {
            event.preventDefault();
            input.focus();
        } else if (!event.altKey && event.key === 'Escape' && document.activeElement === input) {
            feedback.textContent = '';
            activeFile.link.focus();
        }
    });

    window.addEventListener('hashchange', syncLocation);
    document.body.classList.add('is-terminal');
    form.hidden = false;
    status.hidden = false;
    shortcut.hidden = false;
    syncLocation();
})();
