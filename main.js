(() => {
    const output = document.querySelector('#terminal-output');
    const files = Array.from(document.querySelectorAll('.nav__item'), (link) => ({
        link,
        name: link.dataset.file,
        section: document.querySelector(link.hash)
    }));
    const home = files[0];
    const projects = files.find((file) => file.link.hash === '#projects');
    const posts = files.find((file) => file.link.hash === '#posts');
    const currentNote = document.querySelector('#currentNote');
    const status = document.querySelector('#sectionStatus');
    const form = document.querySelector('#terminal-command');
    const input = document.querySelector('#command');
    const options = document.querySelector('#command-options');
    const example = document.querySelector('.command-example');
    const [completionPrefix, completionSuffix] = document.querySelector('.command-completion').children;
    const feedback = document.querySelector('#command-feedback');
    const shortcut = document.querySelector('.shortcut');
    const spanish = document.documentElement.lang === 'es';
    const projectDirectory = spanish ? 'proyectos' : 'projects';
    const messages = spanish ? {
        help: '/<archivo> · buscar y abrir | ls · listar archivos | ls proyectos/ · ver proyectos | ls posts/ · ver posts | cat <archivo> · abrir un archivo | whoami · volver al inicio',
        missing: 'Archivo desconocido. Usa ls para ver los nombres.',
        unknown: 'Comando desconocido. Escribe help para ver los comandos.'
    } : {
        help: '/<file> · find and open | ls · list files | ls projects/ · view projects | ls posts/ · view posts | cat <file> · open a file | whoami · return home',
        missing: 'Unknown file. Use ls to see the filenames.',
        unknown: 'Unknown command. Type help to see the commands.'
    };
    let activeFile;
    let matches = [];
    let selected = 0;
    const slashEntries = files.map((file) => {
        const command = '/' + file.name;
        const option = document.createElement('li');
        option.id = 'command-option-' + file.section.id;
        option.setAttribute('role', 'option');
        option.textContent = command;
        options.append(option);
        return { file, command, option };
    });
    const examples = ['#experience', '#skills', '#projects', '#posts'].map((hash) =>
        slashEntries.find(({ file }) => file.link.hash === hash).command
    );
    let exampleIndex = 0;

    function showExample() {
        const command = examples[exampleIndex];
        example.textContent = command;
        example.style.setProperty('--example-length', command.length);
    }

    example.addEventListener('animationiteration', () => {
        exampleIndex = (exampleIndex + 1) % examples.length;
        showExample();
    });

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

    function selectSuggestion(index, scroll = false) {
        matches[selected]?.option.setAttribute('aria-selected', 'false');
        selected = index;
        const entry = matches[selected];
        entry.option.setAttribute('aria-selected', 'true');
        input.setAttribute('aria-activedescendant', entry.option.id);
        completionPrefix.textContent = input.value;
        completionSuffix.textContent = input.value.length > 1 ? entry.command.slice(input.value.length) : '';

        if (scroll) entry.option.scrollIntoView({ block: 'nearest' });
    }

    function closeSuggestions() {
        options.hidden = true;
        input.setAttribute('aria-expanded', 'false');
        input.removeAttribute('aria-activedescendant');
        completionPrefix.textContent = '';
        completionSuffix.textContent = '';
    }

    function findSuggestions(value) {
        return value.startsWith('/') ? slashEntries.filter(({ command }) => command.startsWith(value)) : [];
    }

    function refreshSuggestions() {
        matches = findSuggestions(input.value.toLowerCase());
        if (!matches.length) {
            closeSuggestions();
            return;
        }

        for (const entry of slashEntries) {
            entry.option.hidden = !matches.includes(entry);
            entry.option.setAttribute('aria-selected', 'false');
        }
        options.hidden = false;
        options.scrollTop = 0;
        input.setAttribute('aria-expanded', 'true');
        selectSuggestion(0);
    }

    function openSuggestion(entry) {
        input.value = '';
        closeSuggestions();
        feedback.textContent = '';
        if (entry) openFile(entry.file);
        else feedback.textContent = messages.missing;
    }

    input.addEventListener('input', refreshSuggestions);
    input.addEventListener('focus', refreshSuggestions);
    form.addEventListener('focusout', (event) => {
        if (!form.contains(event.relatedTarget)) closeSuggestions();
    });
    options.addEventListener('mousedown', (event) => event.preventDefault());
    options.addEventListener('click', (event) => {
        const entry = matches.find(({ option }) => option === event.target);
        if (entry) openSuggestion(entry);
    });

    input.addEventListener('keydown', (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
        if (options.hidden) {
            if (event.key === 'ArrowDown') refreshSuggestions();
            return;
        }

        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const offset = event.key === 'ArrowDown' ? 1 : -1;
            selectSuggestion(Math.max(0, Math.min(selected + offset, matches.length - 1)), true);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            closeSuggestions();
        } else if (event.key === 'ArrowRight' && input.selectionStart === input.value.length) {
            event.preventDefault();
            input.value = matches[selected].command;
            refreshSuggestions();
        }
    });

    document.addEventListener('click', (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest('.nav__item, .workspace-brand, .contact-cta, .skip-link');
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
        const value = input.value.trim().toLowerCase();
        if (value.startsWith('/')) {
            const entry = options.hidden ? findSuggestions(value)[0] : matches[selected];
            openSuggestion(entry);
            return;
        }

        const [command, argument, extra] = value.split(/\s+/);
        if (!command) return;

        input.value = '';
        feedback.textContent = '';
        if (command === 'whoami' && !argument) {
            openFile(home);
        } else if (command === 'ls' && !extra && argument?.replace(/\/$/, '') === projectDirectory) {
            openFile(projects);
        } else if (command === 'ls' && !extra && argument?.replace(/\/$/, '') === 'posts') {
            openFile(posts);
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
    showExample();
    syncLocation();
})();
